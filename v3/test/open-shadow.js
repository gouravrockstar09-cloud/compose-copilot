// Test-only helper: runs in the fixture page's main world before the adapter
// script and makes closed shadow roots open so automated checks can read them.
(() => {
  const original = Element.prototype.attachShadow;
  Element.prototype.attachShadow = function attachShadow(init) {
    return original.call(this, { ...(init || {}), mode: "open" });
  };
})();
