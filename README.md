# Netify inspector

<p>
  <a href="https://netifyjs.dev">Website</a> ·
  <a href="https://netifyjs.dev/production/inspector">Docs</a> ·
  <a href="LICENSE">MIT licence</a>
</p>

Runs a [Netify](https://github.com/netifyjs/netify) server with a web page for watching its connections and packets.

```sh
bunx @netifyjs/inspector src/main.ts
```

The page is on `http://127.0.0.1:7100`. Needs Netify 2.0.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/netifyjs/inspector/main/.github/assets/dark.png" />
  <img alt="Connections page" src="https://raw.githubusercontent.com/netifyjs/inspector/main/.github/assets/light.png" />
</picture>

Click a connection to see its pipeline and the bytes going through it. The packets and world pages need [`@netifyjs/protocol`](https://github.com/netifyjs/protocol).

## Flags

Flags go before the file. This uses port 7200 and restarts the server when a file changes:

```sh
bunx @netifyjs/inspector -p 7200 -w src/main.ts
```

`--help` lists the rest.

## Development

Clone netify and protocol next to this repo, then build and link both.

```sh
cd netify
bun install && bun run build && bun link

cd ../protocol
bun install && bun run build && bun link

cd ../inspector
bun install
bun run check
```

## Licence

[MIT](LICENSE) © 2019-present Sxip
