# Third-party notices

The Blender Workbench plugin bundles the following third-party software.

## sculta-3d 0.4.7 — GPL-3.0-or-later

- Upstream: <https://github.com/wrong-nebula/sculta>
- Author: wrong-nebula
- License: GNU General Public License v3.0 or later (`GPL-3.0-or-later`)
- What is bundled: the browser build (`sculta-3d/edge`), and the Sculta WASM
  engine copied to `vendor/sculta.wasm` for the Host and the browser preview.
- The plugin as a whole is distributed under `GPL-3.0-or-later`; the full
  license text is in [LICENSE](./LICENSE). The upstream license text is also
  kept at `vendor/LICENSE-sculta`.

## three.js 0.187.0 — MIT

- Upstream: <https://github.com/mrdoob/three.js>
- Author: three.js authors
- License: The MIT License
- What is bundled: the WebGL renderer, `GLTFLoader`, `OrbitControls`,
  `RoomEnvironment`, and the PMREM generator, compiled into `client.js` for the
  3D preview.

## esbuild 0.28.2 — MIT (development only)

- Upstream: <https://github.com/evanw/esbuild>
- License: The MIT License
- Used only at build time (`build.mjs`) to bundle `src/client.jsx`; not shipped
  in the client bundle.
