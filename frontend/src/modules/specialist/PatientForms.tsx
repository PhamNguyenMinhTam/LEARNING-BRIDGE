import type {
  EducationalNote,
  GoalInput,
  LearningGoal,
  NoteInput,
} from "@mindora/shared";

export function GoalForm({
  goal,
  busy,
  save,
  cancel,
}: {
  goal?: LearningGoal;
  busy: boolean;
  save: (value: GoalInput) => void;
  cancel: () => void;
}) {
  return (
    <form
      className="patient-form"
      onSubmit={(event) => {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        save({
          title: String(values.get("title")),
          category: String(values.get("category")),
          description: String(values.get("description")) || null,
          reviewOn: String(values.get("reviewOn")) || null,
        });
      }}
    >
      <h3>{goal ? "Edit learning goal" : "New learning goal"}</h3>
      <fieldset disabled={busy}>
        <label>
          Title
          <input
            name="title"
            required
            maxLength={160}
            defaultValue={goal?.title}
          />
        </label>
        <label>
          Category
          <input
            name="category"
            required
            maxLength={64}
            defaultValue={goal?.category}
          />
        </label>
        <label>
          Description
          <textarea
            name="description"
            aria-label="Description"
            maxLength={2000}
            defaultValue={goal?.description ?? ""}
            rows={4}
          />
        </label>
        <label>
          Review date
          <input
            name="reviewOn"
            type="date"
            max="9999-12-31"
            min="1000-01-01"
            defaultValue={goal?.reviewOn ?? ""}
          />
        </label>
        <div className="patient-actions">
          <button className="patient-primary" type="submit">
            {busy ? "Saving…" : "Save goal"}
          </button>
          <button type="button" onClick={cancel}>
            Cancel
          </button>
        </div>
      </fieldset>
    </form>
  );
}

export function NoteForm({
  note,
  busy,
  save,
  cancel,
}: {
  note?: EducationalNote;
  busy: boolean;
  save: (value: NoteInput) => void;
  cancel: () => void;
}) {
  return (
    <form
      className="patient-form"
      onSubmit={(event) => {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        save({
          body: String(values.get("body")),
          visibility:
            values.get("visibility") === "AUTHOR_ONLY"
              ? "AUTHOR_ONLY"
              : "CARE_TEAM",
        });
      }}
    >
      <h3>{note ? "Edit educational note" : "New educational note"}</h3>
      <fieldset disabled={busy}>
        <label>
          Note
          <textarea
            name="body"
            aria-label="Note"
            required
            maxLength={4000}
            defaultValue={note?.body}
            rows={5}
          />
        </label>
        <label>
          Visibility
          <select
            name="visibility"
            aria-label="Visibility"
            defaultValue={note?.visibility ?? "CARE_TEAM"}
          >
            <option value="CARE_TEAM">Care team</option>
            <option value="AUTHOR_ONLY">Only me</option>
          </select>
        </label>
        <div className="patient-actions">
          <button className="patient-primary" type="submit">
            {busy ? "Saving…" : "Save note"}
          </button>
          <button type="button" onClick={cancel}>
            Cancel
          </button>
        </div>
      </fieldset>
    </form>
  );
}
