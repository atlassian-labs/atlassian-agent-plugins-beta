# Create A Jira Work Item

## Start

Take the first row that matches:

| Trigger | Start |
| --- | --- |
| The user supplied both the Title and the Description | `Dictated`: use them as given. Do not rewrite, reorder, or add to them. Skip `Draft` |
| The session holds what the item is about: a diff hunk, failing input, review comment, error, message, or user answer | `Warm Start`: draft from it |
| It does not | `Cold Start`: ask once, in one turn, what the item is about, in the user's own terms, and, where it is not already known, the project key. Do not ask the user to fill in template fields. Draft from the answer |

A request that says what the item is about counts as the session holding it.

## Draft

1. Call `list_templates` with `kind` `work-item`.
2. Pick the one template whose name and `description` fit what the item is about and, where the request names a work type, that work type. Where none fits, pick the closest, `task` among the built-ins. Do not ask which template to use.
3. Call `show_template` with `kind` `work-item` and the name.
4. Write the Description as `show_template`'s result says, following each field's `guidance`. Write no placeholder, `None`, or `TBD`. Keep each value inside its `length`. Carry a template field that is required and has no inferable value to `Create` as a gap.
5. Write the Title as one imperative line under 80 characters, with no work item key.

## Match

1. Take the parent the request names. Where the request asks for a sub-task and names none, take the work item the session is working on, else ask for the parent. Take the project key from the parent's key where there is a parent, else from the request or the session; where none gives one, ask for it.
2. Call `show_project` with the key as `project`.
3. Pick the work type from those `show_project` lists, taking the first that applies:
   - The one the request names, where the list has it. Where it does not, pick by the bullets below and carry the pick to `Create` as a blocking question.
   - The one `show_template`'s `work-type` names, where `Draft` ran and it gives one that the list has.
   - The one that fits the Title and Description. Where more than one fits, pick the closer and carry the alternative to `Create` as a non-blocking question. Where none fits, pick the closest and carry that as the question.

   Pick a sub-task work type only where the request asks for a sub-task.
4. For each field the work type's `required` lists other than Summary, Description and Parent, take a value from the request or the draft. Carry a field with no inferable value to `Create` as a blocking question, with its allowed values where it lists them.
5. Take the key of each work item the request or the session says this one is blocked by or blocks.

## Create

1. Where a blocking question is open, ask every one in one message. Apply the answers, redoing `Match` where one changed the project or work type.
2. Tell the user every non-blocking question and gap carried here.
3. Call `create_work_item` with the Title as `summary`, the Description, the project, work type and parent from `Match`, in `fields` each value taken in `Match`, and in `blocked_by` and `blocks` the keys taken in `Match`. Follow its result.
