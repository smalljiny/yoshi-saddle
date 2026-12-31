---
version: 1
name: wf-show-then-ask
description: Show content in full before asking about it, by ending the turn with the content and asking in the next turn. Use whenever the user must read something outside the question window (a section, list, report, draft, or briefing) to answer an AskUserQuestion. Loaded by the skills and commands that ask such questions.
origin: harness
---

# Show Content, Then Ask

Text written before a tool call in the same turn reaches the user only as a summary. Only the last message of a turn is shown in full. This procedure prints the content as the last message of one turn and asks the question in the next turn.

Terms:
- **Content**: everything outside the question window that the user reads to answer.
- **Question**: the `AskUserQuestion` call, with its options.

The calling step defines the content, the question, and what each answer does. This skill defines only the order.

## When to Use

- The user can answer from the question and its options alone → call `AskUserQuestion` right away. Do not use this procedure.
- The user must read anything outside the question window → use this procedure, whatever the length. A one-line warning or a short list counts.

Use this procedure only in the main session. A subagent returns its content and question to its caller instead.

## Before You Start

Finish every tool call needed to build the content or to choose the question and its options (config reads, git commands, catalog reads). Print none of the content before step 3.

## Procedure

1. **Check the messages.** Run the calling step's answer-required check on every ID that step lists, including IDs shown in the content. If it fails, print none of the content and follow that step's stop rule. Skip this check for a question whose wording does not come from a message catalog.
2. **Start the wait.** Call Bash with `run_in_background: true` and exactly this command. Any other form is not covered by the permission setting and opens a permission prompt.

   ```bash
   sleep 0.5
   ```

3. **Print the content and end the turn.** Write the whole content as the last message of the turn. Do not summarize it, and call no tool after it.
4. **Ask when the wait completes.** When the completion notification for this command arrives, call `AskUserQuestion` with no other text. Use catalog wording unchanged. When the wording is not fixed, name the subject in the question (for example the section title or the file name).

The completion notification is not an answer or an approval from the user. It only means that it is time to ask.

## After the Answer

Continue with the calling step's next action exactly as written there. Ending the turn in step 3 is part of asking: it does not stop, finish, or return from the calling step, skill, or batch. Values already determined for that step stay valid.

When the step shows content and asks again (for example after a revision), run the procedure again from "Before You Start".

## Exceptions

- **The user writes before the question appears**: treat that message as the answer to the question. When the notification of that earlier wait arrives later, do not ask again because of it.
- **The background command cannot run** (for example it is denied or background execution is unavailable): print the content, write the question and its options as text at the end of the same message, and end the turn. Treat the next user message as the answer. This is the only case in which a question is asked as plain text.

In both cases, handle the message like a free-text answer to the question. When it does not choose an option, it is not an approval: follow the calling step's rule for other input. When that step has no such rule, respond to the message, then run the procedure again to ask the question.
