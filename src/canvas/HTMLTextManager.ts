import HTMLText from '../graphic/HTMLText';
import Displayable from '../graphic/Displayable';

interface Entry {
    el: HTMLText
    node: HTMLElement
    box: HTMLElement
    canvas: HTMLCanvasElement
    ready: boolean
    painted: boolean
    failed: boolean
    width?: number
    height?: number
}

/**
 * Owns drawable subtrees for one painter. Drawing must happen on the same
 * canvas that laid out the node, inside the ordinary sorted brush pass.
 */
export default class HTMLTextManager {
    private _entries: {[id: number]: Entry} = {};
    private _layers: HTMLCanvasElement[] = [];
    private _owned: HTMLCanvasElement[] = [];
    private _waiters: ((success: boolean) => void)[] = [];

    private _onPaint = (event: Event) => {
        const changed: HTMLElement[] = (event as any).changedElements;
        let dirty: HTMLText;
        for (const id in this._entries) {
            const item = this._entries[id];
            // A paint already queued by a previous layer may fire after a node
            // is mounted, before that node has its own cached paint record.
            if (item.canvas === event.target && (!changed || changed.indexOf(item.box) >= 0)) {
                item.ready = true;
                item.failed = false;
                item.el.markRedraw();
                dirty = item.el;
            }
        }
        if (dirty && dirty.__zr) {
            // Redraw in z order, respecting the current transforms and clip paths.
            dirty.__zr.flush();
        }
    };

    isActive() {
        return this._layers.length > 0;
    }

    private _remove(item: Entry) {
        if (item.box.parentNode) {
            item.box.parentNode.removeChild(item.box);
        }
        if (item.node.parentNode === item.box) {
            item.box.removeChild(item.node);
        }
        delete this._entries[item.el.id];
    }

    sync(list: Displayable[], width?: number, height?: number) {
        if (!this.isActive()) {
            return;
        }
        const live: {[id: number]: boolean} = {};
        for (let i = 0; i < list.length; i++) {
            const el = list[i];
            if (el instanceof HTMLText && el.shouldBePainted(width, height, true, true)) {
                live[el.id] = true;
            }
        }
        const used: HTMLCanvasElement[] = [];
        for (const id in this._entries) {
            const item = this._entries[id];
            if (!live[id] || item.el.style.html !== item.node) {
                this._remove(item);
            }
            else if (used.indexOf(item.canvas) < 0) {
                used.push(item.canvas);
            }
        }
        for (let i = 0; i < this._layers.length; i++) {
            const layer = this._layers[i];
            if (used.indexOf(layer) < 0) {
                layer.removeEventListener('paint', this._onPaint);
                const idx = this._owned.indexOf(layer);
                if (idx >= 0) {
                    this._owned.splice(idx, 1);
                    layer.removeAttribute('content');
                }
            }
        }
        this._layers = used;
    }

    draw(ctx: CanvasRenderingContext2D, el: HTMLText): boolean {
        const canvas = ctx.canvas;
        const node = el.style.html;
        if (!node || !canvas || !canvas.isConnected || !('content' in canvas)
            || typeof (ctx as any).drawElementImage !== 'function') {
            return false;
        }
        const rect = el.getBoundingRect();
        let item = this._entries[el.id];
        if (item && (item.canvas !== canvas || item.node !== node)) {
            this._remove(item);
            item = null;
        }
        if (!item) {
            if (node.parentNode || node.ownerDocument !== canvas.ownerDocument) {
                return false;
            }
            if (this._layers.indexOf(canvas) < 0) {
                if (!canvas.hasAttribute('content')) {
                    canvas.setAttribute('content', 'drawable');
                    this._owned.push(canvas);
                }
                if (canvas.getAttribute('content') !== 'drawable') {
                    return false;
                }
                canvas.addEventListener('paint', this._onPaint);
                this._layers.push(canvas);
            }
            const box = node.ownerDocument.createElement('div');
            box.setAttribute('drawable', '');
            box.style.cssText = 'position:absolute;left:0;top:0;display:grid;padding:0;margin:0;'
                + 'border:0;box-sizing:border-box;overflow:hidden;user-select:text';
            box.appendChild(node);
            item = this._entries[el.id] = {el, canvas, box, node, ready: false, painted: false, failed: false};
            canvas.appendChild(box);
        }
        const box = item.box;
        // Compare numbers, not serialized CSS: fractional widths are rounded by CSSOM.
        if (item.width !== rect.width || item.height !== rect.height) {
            item.width = rect.width;
            item.height = rect.height;
            box.style.width = rect.width + 'px';
            box.style.height = rect.height + 'px';
            item.ready = item.painted = false;
            if ((canvas as any).requestPaint) {
                (canvas as any).requestPaint();
            }
        }
        if (!item.ready) {
            return false;
        }
        try {
            (ctx as any).drawElementImage(box, rect.x, rect.y, rect.width, rect.height);
            item.painted = true;
            return true;
        }
        catch (err) {
            item.failed = true;
            return false;
        }
    }

    settle() {
        if (!this._waiters.length) {
            return;
        }
        let ok = true;
        for (const id in this._entries) {
            const item = this._entries[id];
            if (item.failed) {
                ok = false;
            }
            else if (!item.painted) {
                return;
            }
        }
        this._waiters.splice(0).forEach(resolve => resolve(ok));
    }

    whenReady(timeout: number): Promise<boolean> {
        return new Promise<boolean>(resolve => {
            const done = (ok: boolean) => {
                clearTimeout(timer);
                resolve(ok);
            };
            const timer = setTimeout(() => {
                const index = this._waiters.indexOf(done);
                if (index >= 0) {
                    this._waiters.splice(index, 1);
                }
                done(false);
            }, timeout);
            this._waiters.push(done);
            this.settle();
        });
    }

    clear() {
        this.sync([]);
        this._waiters.splice(0).forEach(resolve => resolve(false));
    }
}
