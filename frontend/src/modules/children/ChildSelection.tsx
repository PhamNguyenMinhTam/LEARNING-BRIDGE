import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";
import type { ChildProfile } from "@mindora/shared";
import { useAuth } from "../auth/context";
import { apiClient, errorMessage } from "../../services/api-client";

type Selection = {
  children: ChildProfile[];
  selected: string;
  loading: boolean;
  error: string;
  select: (id: string) => void;
  refresh: () => Promise<void>;
};
const Context = createContext<Selection | null>(null);

export function ChildSelectionProvider({ children }: PropsWithChildren) {
  const { state } = useAuth();
  const account =
    state.status === "authenticated" && state.user.role !== "ADMIN"
      ? state.user.id
      : "";
  const [data, setData] = useState<{
    account: string;
    children: ChildProfile[];
    selected: string;
    loading: boolean;
    error: string;
  }>({ account: "", children: [], selected: "", loading: false, error: "" });
  const serial = useRef(0);
  const refresh = useCallback(async () => {
    const request = ++serial.current;
    if (!account) {
      setData({
        account: "",
        children: [],
        selected: "",
        loading: false,
        error: "",
      });
      return;
    }
    setData((previous) =>
      previous.account === account
        ? { ...previous, loading: true, error: "" }
        : { account, children: [], selected: "", loading: true, error: "" },
    );
    try {
      const response = await apiClient.get<{ data: ChildProfile[] }>(
        "/children",
      );
      if (!Array.isArray(response.data.data))
        throw new Error("Invalid child list response");
      if (request !== serial.current) return;
      setData((previous) => ({
        account,
        children: response.data.data,
        selected:
          previous.account === account &&
          response.data.data.some((child) => child.id === previous.selected)
            ? previous.selected
            : "",
        loading: false,
        error: "",
      }));
    } catch (error) {
      if (request === serial.current)
        setData({
          account,
          children: [],
          selected: "",
          loading: false,
          error: errorMessage(error),
        });
    }
  }, [account]);
  useEffect(() => {
    const generation = serial;
    void refresh();
    const revalidate = () => void refresh();
    window.addEventListener("focus", revalidate);
    return () => {
      generation.current++;
      window.removeEventListener("focus", revalidate);
    };
  }, [refresh]);
  const select = useCallback(
    (id: string) =>
      setData((previous) =>
        previous.account === account
          ? {
              ...previous,
              selected: previous.children.some((child) => child.id === id)
                ? id
                : "",
            }
          : previous,
      ),
    [account],
  );
  const visible =
    data.account === account && account
      ? data
      : { children: [], selected: "", loading: Boolean(account), error: "" };
  return (
    <Context.Provider value={{ ...visible, select, refresh }}>
      {children}
    </Context.Provider>
  );
}

export function useChildSelection() {
  const value = useContext(Context);
  if (!value) throw new Error("ChildSelectionProvider is missing.");
  return value;
}
