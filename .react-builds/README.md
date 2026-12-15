# Vendored React builds for the `use(store)` arm

These are committed so a plain clone can run `pnpm build --use-store` without building React.
They are only used with `--use-store`. Without the flag the build uses React from npm, as before.

| Folder | Source |
|---|---|
| `react`, `react-dom`, `scheduler` | `build/oss-experimental` from [react/react#38728](https://github.com/react/react/pull/38728) at `7e52f52e80` (`0.0.0-experimental-7e52f52e-20261214`) |
| `babel-plugin-react-compiler` | `yarn workspace babel-plugin-react-compiler build` from the same commit, with the fixes in `compiler-fixes.patch` applied (see `STORE-FIXES.md`) |

The compiler is committed twice: first as built from `7e52f52e80`, then rebuilt with the
fixes, so `git log -p .react-builds/babel-plugin-react-compiler` shows the fixes in the
built output.

To regenerate:

```bash
# react repo, on the PR branch
yarn build react/index,react-dom/index,react-dom/client,scheduler --type=NODE_PROD,NODE_DEV
cp -R build/oss-experimental/{react,react-dom,scheduler} <this repo>/.react-builds/

# compiler
cd compiler && git apply <this repo>/.react-builds/compiler-fixes.patch
yarn workspace babel-plugin-react-compiler build
cp -R packages/babel-plugin-react-compiler/{dist,package.json} <this repo>/.react-builds/babel-plugin-react-compiler/
```
