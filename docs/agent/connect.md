---
title: Run the server, connect your agent
description: Add npx rocket-state mcp to Claude Code, Cursor, Codex or any MCP client, set its port and address, and install the two skills that teach an agent the loop.
---

# Run the server, connect your agent

<p class="lede">The server ships in the package and needs nothing but Node. Your agent's client starts it, your app reports to it, and the agent reads through it. Set it up once per project.</p>

<AgentFlow flow="connect" />

## `npx rocket-state mcp` {#the-server}

An [MCP](https://modelcontextprotocol.io) server that ships with `rocket-state`. Your agent's client starts it, as it starts any local MCP server. In Claude Code:

```bash
claude mcp add rocket-state -- npx rocket-state mcp
```

That is the whole setup on the agent's side. The server listens on `127.0.0.1:7717`, where the app sends by default, and answers its client over standard input and output.

- **No dependencies.** The server is part of the package and uses only Node (18 or later). Installing `rocket-state` in the project is all it needs.
- **Every client, one command.** Claude, Codex, Cursor, or any client that speaks MCP: they all start the same command.
- **The agent only reads.** Six tools read what the app reported and two turn the server's listening off and on. No tool writes to your app: [The loop and the tools](/agent/loop).

## Other clients {#clients}

| Client | Add it with |
| :-- | :-- |
| Claude Code | `claude mcp add rocket-state -- npx rocket-state mcp` |
| A project's `.mcp.json`, Cursor's `.cursor/mcp.json`, and other clients with a JSON configuration | The `mcpServers` entry below |
| Codex | The `[mcp_servers.rocket-state]` table below, in `~/.codex/config.toml` |
| A client that connects by URL | `http://127.0.0.1:7717/mcp`, with `npx rocket-state mcp` started yourself |

```json
{
  "mcpServers": {
    "rocket-state": { "command": "npx", "args": ["rocket-state", "mcp"] }
  }
}
```

```toml
[mcp_servers.rocket-state]
command = "npx"
args = ["rocket-state", "mcp"]
```

Clients that open with a handshake (protocol revisions up to `2025-11-25`) and those that send their revision with every request (`2026-07-28`) are both answered.

## Port, address and flags {#flags}

```bash
npx rocket-state mcp --port 7717 --host 127.0.0.1
```

| Setting | Flag | Environment variable | Default |
| :-- | :-- | :-- | :-- |
| Port | `--port` | `ROCKET_STATE_MCP_PORT` | `7717` |
| Address to listen on | `--host` | `ROCKET_STATE_MCP_HOST` | `127.0.0.1` |
| Another origin whose pages may report | `--allow-origin` | | none |
| MCP over HTTP only, not standard input and output | `--no-stdio` | | off |

- **The app and the server name the same port.** The app sends to `7717` unless it is told otherwise: `enable({ mcp: { port: 7718 } })` with `--port 7718`.
- A flag wins over the environment variable, and `--port=7717` is the same as `--port 7717`. `--port 0` lets the system choose, and the command prints the port.
- **A port in use.** A `rocket-state mcp` started earlier that still holds the port (a client that restarted leaves one behind) is taken over, whatever its version. Another program that holds it stops the command, which says so; it never picks another port by itself, because the app would not know where to send.
- **A phone or a second machine.** `--host 0.0.0.0` lets a device on your network report, and the app is given your computer's address: `enable({ mcp: { host: '192.168.1.20' } })`. Use it only on a network you trust: [who may reach it](/agent/redaction#who-may-report).
- **A page served from elsewhere** (a staging host, a tunnel) is refused until you name it: `--allow-origin https://staging.example.com`. Pages on `localhost`, a name ending in `.localhost` or `.test`, and your private network need no flag.
- The command writes nothing but protocol messages to standard output. What it has to say goes to standard error.

## Teach the agent the loop: `npx rocket-state skills` {#skills}

```bash
npx rocket-state skills
```

Writes two skills into the project, for coding agents that read skills:

| Skill | What it teaches |
| :-- | :-- |
| `rocket-state-mcp` | Setting the server up, the loop of two calls, what each field of an event and of `status` means, and what a result tells about where a bug is |
| `rocket-state` | The library's rules and API, for an app that uses pods |

Then it offers, yes or no, a short section for the project's `AGENTS.md` that tells every agent to use them.

| Option | What it does |
| :-- | :-- |
| `--dir <folder>` | Where the skills go. The default, `.claude/skills`, is where Claude Code looks; give another agent's folder here |
| `--agents-file <file>` | The file the section is offered for. Default `AGENTS.md` |
| `--yes` | Add the section without asking |
| `--no-agents` | Do not add the section, and do not ask |

- **Run it again after an upgrade.** It brings the skills and its own section up to date in place, and leaves every other line of the file as it was.
- The tools describe themselves to every client, so an agent can use them without the skills. The skills matter before the server is connected: they tell an agent how to set it up, and what to read first.
- Every page of these docs is listed, with what it is about, in one file an agent can fetch: [`llms.txt`](https://rocket-state.com/llms.txt).

## Start and stop {#start-and-stop}

The agent can turn the server's listening off and on itself. Neither tool changes anything in your app.

| Tool | The agent asks | What happens |
| :-- | :-- | :-- |
| `stop_server` | Stop collecting, and free the port | The server stops listening, so no app can report. What it received is kept and can still be read |
| `start_server` | Listen again | It listens on the port it had, or on `port` when one is given |

- **The client stays connected.** "Running" means listening for an app. A server a client started keeps answering that client on standard input and output while it is stopped, which is how it can be asked to start again.
- **Another port.** `start_server` with `port` moves the server there, and the app must be given the same port. If another program holds it, the server stays where it was and says so.
- **Without standard input and output.** A server started with `--no-stdio` is reached only through its port, so `stop_server` ends it for good.

`status` says which of the two it is: `running: true` with the address apps report to, or `running: false`.

The full list of flags and of what each tool returns: [the reference](/reference/mcp#command).

<p class="next">Next <a href="/agent/session">Turn a session on</a></p>
