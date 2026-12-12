# Native HTMLText · ZRender 6.1.0 experimental branch

This branch adds a display-list leaf that draws a live DOM subtree directly on the owning Canvas 2D context. No intermediate image is generated for a label. Each renderer owns its DOM registrations and paint listeners. The normal brush pass supplies transforms, stacking, opacity and canvas clips.

## Build and test

From the root of this branch, run the following command with Node.js and npm. This builds from TypeScript sources. The release files in dist belong to upstream 6.1.0.

```sh
npx --yes esbuild@0.28.2 src/all.ts --bundle --global-name=zrender --define:process.env.NODE_ENV='"production"' --outfile=native-html-text/zrender.js
```

Open [test.html](./test.html) in Chrome 157 or newer. A successful run ends with DONE. The unsupported-browser path tests plain text fallback only.

## Usage

```js
const zr = zrender.init(document.getElementById('view'));
const button = document.createElement('button');
button.textContent = 'Inspect';
button.onclick = () => console.log('Selected');
const label = new zrender.HTMLText({
    x: 120, y: 80,
    style: {html: button, text: 'Inspect', width: 96, height: 36, align: 'center'}
});
zr.add(label);
const ready = await zr.whenHTMLTextReady(2500);
```

Supply a fresh detached HTMLElement per label. The renderer owns its attachment until removal. Set text for fallback. Call label.setHTML(newNode) to replace the content. A normal zrender.Text also accepts style.html and creates an HTMLText leaf instead of multiple TSpans. Use zrender.supportsHTMLText() to probe support.

Use fixed width and height in CSS pixels when possible. Missing dimensions are measured synchronously with a temporary grid wrapper once per layout. CSS and text changes trigger paint within the current box. For intrinsic size changes replace the node to repeat layout. Preload fonts and images. Use textContent for external data.

## Scope

- The readiness promise covers the current attached labels, not future animations, CSS changes or asynchronous assets. True also covers a completed fallback with no DOM nodes. Timeout, failed native drawing or disposal during a pending draw returns false.
- The first frame can show fallback text. SVG, SSR and detached or virtual canvas targets use text. HTML is mounted only on connected physical Canvas 2D layers.
- High-DPI export of a scene with HTML uses existing layers. Choose the intended devicePixelRatio during initialization. Extra export pixels upscale the existing scene.
- Browser DOM hit testing can be intercepted by a canvas above the label. Put interactive labels on the top layer. Hover-layer cloning, progressive rendering and CSS-driven automatic relayout are outside this prototype.
