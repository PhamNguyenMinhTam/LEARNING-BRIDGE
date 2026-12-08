# Illustrative Learning Bridge Guide — Pointer Basics

**Demonstration only.** Bibliographic details are unverified, filenames and reading locations are planned examples, and none of the three resources is available for learner use from this guide. No source URLs or actual uploads are supplied. This sample is structurally complete and intentionally ineligible for review submission or publication.

## Basic information

| Item | Illustrative value |
| --- | --- |
| Guide ID | PTR-EXAMPLE |
| Title | Read and change values through C++ pointers |
| Subject | Introduction to C++ Programming |
| Lesson | Pointer Basics |
| Intended audience | First-year beginners |
| Prerequisites | Declare and initialize an `int`, read an assignment, and recognize when a local variable's block ends. |
| Scope | Pointers to live local `int` objects, simple dereferencing, and recognizing a null pointer in C++11 or later. |
| Author | Example instructor (fictional role label) |
| Last updated | 2026-12-08 (illustrative date) |

## Primary material reference

| Item | Illustrative value |
| --- | --- |
| Title | Unassigned primary course material (demonstration label) |
| Author or organization | Unknown |
| Edition or version | Unknown |
| Relevant chapter or section | Pointer basics (planned topic label; actual section unknown) |
| Official URL | Unknown; none supplied |

## Learning requirements

| Order | ID | Learner can |
| --- | --- | --- |
| 1 | LR-1 | Declare an `int*` and initialize it with the address of a live `int` using `&`. |
| 2 | LR-2 | Trace a read and a write through `*p` and give the resulting value of the original variable. |
| 3 | LR-3 | Recognize that dereferencing a null pointer or a pointer to a local object whose lifetime has ended is invalid. |

## Alternative resources

| ID | Resource and description | Type and planned access | Role | Attribution and permissions |
| --- | --- | --- | --- | --- |
| RES-1 | Pointer concepts handout, covering addresses and dereferencing | Instructor-authored PDF, planned filename `pointer-concepts.pdf` | Main alternative | Planned original material by the example instructor. Confirm authorship and permission before upload. |
| RES-2 | Introductory reading on pointer initialization and use, to be selected | External reading, source and URL unassigned | Main alternative | Creator and sharing information unknown. Verify and record the attribution and permission applicable to linking before publication. |
| RES-3 | Writing through a pointer and testing for null, a tracing exercise | Instructor-authored PDF, planned filename `pointer-tracing-exercise.pdf` | Supplementary | Planned original material by the example instructor. Confirm authorship and permission before upload. |

Planned language is English. Edition information is unassigned. The table below shows intended assessments of planned content and carries no assessment of an actual external source.

## Coverage mappings

| Resource | Requirement | Level | Planned reading location | Explanation |
| --- | --- | --- | --- | --- |
| RES-1 | LR-1 | `covered` | Page 1, “Declare and initialize” | Explains `int* p = &value;` and distinguishes the pointer from the object. |
| RES-1 | LR-2 | `partial` | Page 2, “Reading through a pointer” | Illustrates reading `*p`. It leaves out assignment through `*p`. |
| RES-1 | LR-3 | `not_covered` | None | The planned handout assumes a live object and discusses neither null nor object lifetime. |
| RES-2 | LR-1 | `covered` | Target section “Address-of and pointer initialization” | The source selection should illustrate matching `int*` with the address of a live `int`. |
| RES-2 | LR-2 | `partial` | Target section “Dereferencing for a read” | The planned extract reinforces reads; it does not practice writes to the original variable. |
| RES-3 | LR-2 | `covered` | Pages 1–2, exercise 1 | Learners trace both `before = *p` and `*p = 7`, then check the original variable. |
| RES-3 | LR-3 | `partial` | Page 2, exercise 2 | Tests for `nullptr` before dereferencing. It does not address a pointer after the object's lifetime ends. |

RES-2/LR-3 and RES-3/LR-1 have no mapping. The guide makes no assessment for those pairs.

## Overall gap summaries

| Requirement | Instructor assessment across the study path | Supplement and remaining gap |
| --- | --- | --- |
| LR-1 | RES-1 introduces declaration and initialization; RES-2 reinforces the same operation. | No supplement needed for the planned scope. |
| LR-2 | RES-1 and RES-2 practice reading only. RES-3 covers the missing write and links it to the original variable's value. | RES-3 closes the planned resource-level gap. |
| LR-3 | RES-3 covers recognizing and checking null. None of the recommended material teaches learners to trace the lifetime of a local object after its block ends. | Unresolved. An instructor should provide a separate object-lifetime walkthrough before relying on this guide for the full requirement. The self-check flags the hazard but does not teach that walkthrough. |

## Study path

| Step | Resource | Planned reading instruction | Purpose |
| --- | --- | --- | --- |
| 1 | RES-1 | Read page 1, “Declare and initialize,” then read the first example on page 2. | Distinguish the address, pointer, and value obtained through the pointer. |
| 2 | RES-2 | Read the planned sections on initialization and dereferencing for a read. Find the object that matches the pointer's type. | Reinforce how `&` and `*` relate when the object is live. |
| 3 | RES-3 | Complete exercise 1 on pages 1–2, then exercise 2 on page 2. Write down the original variable's final value and identify the null case. | Practice the write missing from the main alternatives and recognize when a null pointer must not be dereferenced. |

## Self-check

1. **Q-1 (LR-1).** Given `int value = 5;`, which declaration gives `p` the address of `value`?
   - A. `int* p = value;`
   - B. `int* p = &value;`
   - C. `int p = &value;`

   **Answer B.** `&value` has type `int*` and points to the live `int` object.

2. **Q-2 (LR-2).** After `int value = 5; int* p = &value; int before = *p; *p = 7;`, what are `before` and `value`?
   - A. `before == 7`, `value == 7`
   - B. `before == 5`, `value == 5`
   - C. `before == 5`, `value == 7`

   **Answer C.** `before` is a copy of the original value. Assigning to `*p` changes the object `p` points to, which is `value`.

3. **Q-3 (LR-3).** Which pointer is guaranteed to be safe to dereference in its stated situation?
   - A. A pointer initialized to `nullptr`.
   - B. A pointer to a local `int` after the block containing that object has ended.
   - C. An `int*` initialized with `&value` while the initialized `int value` is still alive.

   **Answer C.** The pointer in C designates a live object. A null pointer designates no object, and the object in B no longer exists.

These answers are available for self-study. No grade or stored learner result is implied.

## Review and publication metadata

- Guide state: `draft` (illustrative).
- Review action, reviewer, reason, and timestamp: none; no review has occurred.
- Subject-matter review: not performed. No endorsement is claimed.
- Publication date and public location: none.

**Limitation.** The study path does not teach full object-lifetime reasoning for LR-3 and is not a full substitute for the lesson. Replace all planned resources and unverified references with usable, attributed material before considering publication.
