# dsh-custom-ui

Custom UI plugin for [DeepSeek Harness](https://github.com/esengine/DeepSeek-Reasonix) Web.

Adds a right-side file-tree sidebar, workspace file open, and an account balance meter in the composer stats line.

## Features

- **Balance meter** — shows DeepSeek account balance in the composer stats line (reads credential via the credentials seam; API key never crosses to the browser)
- **File tree sidebar** — right-side workspace file tree for quick navigation
- **Workspace file open** — open files/folders with the system default

## Install

```sh
dsh plugin --profile web add dsh-custom-ui
```

Then restart `dsh web`.

## Development

```sh
# host half (server routes)
pnpm run dev:web   # from the DSH checkout, for client-plugin HMR

# build
pnpm build
```

## License

MIT
