# Native HTMLText · ZRender 6.1.0 experimental branch

This branch adds a display-list leaf that draws a live DOM subtree directly on the owning Canvas 2D context. No intermediate image is generated for a label. Each renderer owns its DOM registrations and paint listeners. The normal brush pass supplies transforms, stacking, opacity and canvas clips.

## Interactive example

[Compare live controls and raster labels](https://susiwen8.github.io/echarts/gallery/en/modes.html#auto).
After building zrender.js below, run `node native-html-text/build-demo.cjs` with esbuild
on PATH (or set HTML_TEXT_ESBUILD to its path). Open modes.html and use Tab and Enter.
The example chooses HTMLText for live controls and Image for static snapshots.
The choice is made by the example. There is no htmlMode property on HTMLText.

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

Use fixed width and height in CSS pixels when possible. Missing dimensions are measured synchronously with a temporary grid wrapper once per layout. On each canvas paint, only changed boxes with an intrinsic axis are measured. The leaf and its parent Text update their bounds when the content grows or shrinks. Explicit dimensions stay fixed. For in-place content changes, increment `style.htmlRevision` via `setStyle` before calling `whenHTMLTextReady` to include the next paint. This does not rerun a chart's global label layout. Preload fonts and images. Use textContent for external data.

## Progressive Canvas rendering

Use a shared nonzero `incremental` ID on consecutive HTMLText leaves or Text objects with `style.html` to let the Canvas painter spread work across frames. Use `IncrementalDisplayable` to append persistent chunks in insertion order.

```js
const batch = new zrender.IncrementalDisplayable();
zr.add(batch);
function append(rows) {
    batch.addDisplayables(rows.map(row => {
        const node = document.createElement('span');
        node.textContent = row.title;
        return new zrender.HTMLText({
            x: row.x, y: row.y, style: {html: node, text: row.title, width: 96, height: 24}
        });
    }));
    return zr.whenHTMLTextReady();
}
```

Each append can retain the previous pixels. A live DOM change, a label move or a layer clear may require replaying the entire shared incremental layer, including earlier geometry. The painter keeps existing DOM nodes during that replay. The readiness promise includes later slices of the current paint pass. Call `batch.clearDisplaybles()` (the existing API spelling) to release the batch. Temporary leaves supplied with `addDisplayable(label, true)` last for one brush and use text fallback.

## Scope

- The readiness promise covers attached labels. If the document is loading fonts when the frame settles, it also waits for the next paint after font loading. Future animations, CSS changes and image loads are outside that frame. True also covers a completed fallback with no DOM nodes. Timeout, failed native drawing or disposal during a pending draw returns false.
- The first frame can show fallback text. SVG, SSR and detached or virtual canvas targets use text. HTML is mounted only on connected physical Canvas 2D layers.
- High-DPI export of a scene with HTML uses existing layers. Choose the intended devicePixelRatio during initialization. Extra export pixels upscale the existing scene.
- Browser DOM hit testing can be intercepted by a canvas above the label. Put interactive labels on the top layer. Hover-layer cloning is unsupported. Chart-wide label layout and collision handling belong to the ECharts integration.

## Regression checks

Run `npm test -- --runInBand HTMLText` after installing the project dependencies. The Jest tests use a simulated canvas to cover node ownership, paint ordering, failure, timeout, cleanup and text selection.

After building the browser bundle above, open [test.html](./test.html) to check real Canvas pixels at DPR 1, 1.5, 2 and 3. The checks cover rotation, scaling, clip removal, overlapping fills, animation, disjoint dirty rectangles, retained chunks and multi-frame incremental replay. [Forced fallback](./test.html?fallback) disables the native method in that page only. It also exercises ordinary rectangles on a canvas with no HTML content.

To automate both paths, run the following commands from the repository root with Chrome installed.

```sh
tools=$(mktemp -d)
npm install --prefix "$tools" --no-save playwright@1.62.0
NODE_PATH="$tools/node_modules" node native-html-text/check.cjs chrome
```

The Chrome run requires the native API. For a different engine, install it with `"$tools/node_modules/.bin/playwright" install firefox` and replace `chrome` with `firefox`, `webkit` or `chromium` as appropriate. These runs detect support at runtime.

## Canvas animation options

The default renderer keeps HTML in the normal display list. To isolate topmost labels and reuse a frame while panning, pass the options at initialization.

```js
const zr = zrender.init(root, {
    renderer: 'canvas',
    htmlText: {cache: 'layer', willReadFrequently: true}
});
```

- `separateLayer: true` uses a separate Canvas for the trailing run of HTML labels on each zlevel. Either cache mode or the readback hint also enables isolation. Interleaved foreground elements retain their original order. A single user-supplied Canvas cannot be split.
- The isolated layer uses dirty rectangles for sparse updates and a full repaint for widespread changes. Fully offscreen labels are detached and mounted again when visible. A fixed width and height avoid synchronous intrinsic sizing. The formatter still runs for offscreen data.
- `cache: 'layer'` reuses pixels and moves the DOM hit targets together when all visible labels translate by the same amount. Content changes, clipping, a new element order, or a source cropped at the viewport edge require a repaint. Export includes the layer offset.
- `cache: 'bitmap'` additionally packs labels at the layer DPR into a shared bitmap. The source Canvas renders the tiles before the normal clear, then the brush pass applies each label's opacity once. The atlas is bounded by the layer area and 16 megapixels per layer. Overflow, transformed or clipped labels, missing geometry support, and individual DOM updates fall back to live drawing. Browser rasterization and fractional positioning can differ from the default path.
- `willReadFrequently: true` requests a context hint only on the isolated layer. Performance depends on the browser and GPU. Test both settings with the actual chart.
- `interactive: false` makes HTML descendants inert, including for keyboard focus and selection, and skips geometry updates for atlas tiles. Use it only for visual annotations. The default is interactive.

The browser suite checks interaction, DPR scaling, compositing, order, invalidation and cleanup. Measure the actual frame rate separately using the ECharts benchmark.
