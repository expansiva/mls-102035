# agentModuleChain

The conductor: one command takes a module from the request to the close. No model, no prompt, no schema.

```
@@agentModuleChain {"moduleName":"<m>"}
@@agentModuleChain {"moduleName":"<m>","request":"<text>"}    when the module does not exist yet
```

## Files

- `next.ts`: the table. From a `ModuleView` it returns the next command, `done` or a refusal. Pure.
- `view.ts`: fills the `ModuleView` from the module on disk. Writes nothing.
- `agentModuleChain.ts`: the agent. One step per command.
- `nodejsRunChain.ts`: the script of the command line.

## One step

1. Reads the module and takes the next command.
2. Waits 2 s: two tasks created in the same second can get the same identifier.
3. Runs the agent to its end in its own task (`loadAgent`, `executeBeforePrompt`, new context in the same room).
4. It is a success only with the task `done` and no result that begins with `refused:` or `failed:`, and no close that
   answers with `repeat` or `releaseNotClosed`.
5. For a command of an accepted application, records its phase with `recordL4ImplementationPhase` when the pipeline file
   does not say `repeat` or `failed`. The smoke, run by the shell, is recorded when `smoke.json` proves it.

It stops on: a failure (with agent, command and reason), an exception, the child task with the identifier of its own
task, a command that changed nothing, a refusal of the table. A `LimitAbort` is thrown on. It repairs and deletes
nothing. Sending the same command again takes it up from what is on disk.

A file that says a materialization or a command of the application failed stops the chain only after that command ran
in this run: a new run sends it again, once. A smoke with a block stops until the report calls that smoke old.

## Results

- One `step <n>: {command, task, cost, ms}` per command.
- The last one begins with `done:`, `system:`, `refused:` or `failed:`, followed by JSON with the list of commands and
  `totalCost`.
- `system:` is the smoke: a command of the shell, which no agent runs. In the Studio the chain stops there and shows it.

## Cost and step limits

`--max-cost` and `--max-steps` of the command line hold **for each task, not for the chain**: the cost is not added up
between tasks. The conductor only shows the sum (`totalCost`); `--task-json` writes only the task of the conductor, so
each step says its own task, cost and time.

## Command line

From `mls-base`:

```
npx tsx --import ./test/register-hooks.mjs mls-102035/l2/agentModuleChain/nodejsRunChain.ts <m> --project <id> [--request "<text>"] [--thread <id>] [--max-cost <usd>] [--max-steps <n>]
```

It sends the conductor with `collabmsg`, runs the smoke when asked and sends the conductor again. It runs only
`l1SmokeCommand` of the module asked, built by the code, never a text that came in an answer. It stops at the end or at
the first error, with the reason and the output.
