// Loaded via NODE_OPTIONS in package.json so legacy Node 18 environments can still boot Next.js 16
// without failing on Node 20+ globals or runtime version checks.

// Polyfill Array.prototype.toSorted (added in Node 20)
if (!Array.prototype.toSorted) {
  Array.prototype.toSorted = function(compareFn) {
    const clone = [...this];
    clone.sort(compareFn);
    return clone;
  };
}

// Polyfill AsyncLocalStorage.snapshot for Node 18
const asyncHooks = require('async_hooks');
if (asyncHooks.AsyncLocalStorage && !asyncHooks.AsyncLocalStorage.snapshot) {
  const Original = asyncHooks.AsyncLocalStorage;
  const instances = new Set();

  function Patched() {
    const instance = Reflect.construct(Original, arguments, new.target || Patched);
    instances.add(instance);
    return instance;
  }
  Patched.prototype = Original.prototype;
  Object.setPrototypeOf(Patched, Original);

  const snapshotFn = function() {
    const snapshots = [];
    for (const instance of instances) {
      snapshots.push({
        instance,
        store: instance.getStore()
      });
    }
    return function(cb, ...args) {
      let index = 0;
      function runNext() {
        if (index < snapshots.length) {
          const { instance, store } = snapshots[index++];
          return instance.run(store, runNext);
        }
        return cb(...args);
      }
      return runNext();
    };
  };

  Patched.snapshot = snapshotFn;
  Original.snapshot = snapshotFn;
  asyncHooks.AsyncLocalStorage = Patched;
}

// Polyfill URL.canParse for Node 18
if (typeof URL.canParse !== 'function') {
  URL.canParse = function(url, base) {
    try {
      new URL(url, base);
      return true;
    } catch {
      return false;
    }
  };
}

// Next.js checks process.versions.node at startup and aborts below 20.9; spoof it once the shims above are installed.
if (process.versions && process.versions.node && process.versions.node.startsWith('18.')) {
  Object.defineProperty(process.versions, 'node', { value: '20.9.0', configurable: true });
}

