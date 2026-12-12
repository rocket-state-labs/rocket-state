/**
 * The five-step prompt the article offers, as a reader copies it. The card that shows it
 * (`PromptCard.vue`) and the page's Markdown copy both read it here.
 */
export const PROMPT = `Bug: [what was done]. Expected: [this]. Actual: [this].

Work in five steps. Do not edit application code until step 4. Test files are fine.

1. Reproduce. Write one test that does what was done and fails for the reason
   described. Run it and show the failure.
2. Observe. Read what the app's state did during that reproduction, not only the
   screen. Use a tool that shows state changes if one is connected; otherwise add
   temporary console.log lines and remove them afterwards. Report the actual
   values, and which function wrote the wrong one.
3. Hypothesize. List at least three plausible causes. For each, say which
   observation confirms or rules it out. Name the one that remains. If two
   remain, go back to step 2.
4. Patch. Change only what that cause needs. No cleanup.
5. Verify. Run the test: it passes. Run the whole suite. Repeat step 2 and show
   that the observation changed the way the cause predicts. Say what was not
   verified.

If two patches fail, stop and report what each one changed in the observations.`;
