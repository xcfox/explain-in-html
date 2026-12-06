import { buildApiView, buildApiSections, tipSdlPreview, kindClass, KIND_LABEL } from "../../core/api-view.js";
import { API_PANE_KEY } from "../../core/storage.js";
import { defaultApiPane, clampApiPane, isApiOverlay } from "../../core/chrome.js";
import { useSearch } from "../composables/use-search.js";
import { useTabs } from "../composables/use-tabs.js";
import { useCollapse } from "../composables/use-collapse.js";
import { usePersistent } from "../composables/use-persistent.js";
import { useTooltip } from "../composables/use-tooltip.js";
import { useMedia } from "../composables/use-media.js";
import { useListeners } from "../composables/use-listeners.js";
import { useHashNav } from "../composables/use-hash-nav.js";

export const tag = "api-explorer";
export const name = "ApiExplorer";

export function define(Vue) {
  const { computed, ref, nextTick, onMounted } = Vue;
  return {
    name,
    props: { api: { type: Object, required: true } },
    setup(props) {
      const persist = usePersistent(Vue);
      const { viewport } = useMedia(Vue);
      const { listen } = useListeners(Vue);
      const view = computed(() => buildApiView(props.api));
      const types = computed(() => view.value.types);
      const ops = computed(() => view.value.ops);
      const { filter } = useSearch(Vue);
      const collapse = useCollapse(Vue, { storage: persist.storage });
      const tabs = useTabs(Vue, { isOpenable: id => !!types.value[id] });
      const defPane = defaultApiPane(typeof innerWidth === "number" ? innerWidth : 1200);
      const overlay = computed(() => isApiOverlay(viewport.value));
      const paneW = ref(clampApiPane(persist.readNumber(API_PANE_KEY, defPane), typeof innerWidth === "number" ? innerWidth : 1200, { overlay: isApiOverlay(typeof innerWidth === "number" ? innerWidth : 1200) }));
      const tip = useTooltip(Vue, { delay: 260 });

      const sections = computed(() => buildApiSections(view.value, filter.value, collapse.collapsed.value));
      const empty = computed(() => sections.value.length === 0);
      const brand = computed(() => (props.api && props.api.name) || "GraphQL");
      const stats = computed(() => {
        const nOps = ops.value.length;
        const nTypes = Object.keys(types.value || {}).length;
        return `${nOps} 操作 · ${nTypes} 类型`;
      });
      const tipView = computed(() => {
        const n = tip.tip.payload;
        const t = n && types.value[n];
        return t ? Object.assign({ name: n }, tipSdlPreview(t)) : null;
      });
      function afterTick(fn) {
        if (typeof nextTick === "function") nextTick(fn);
        else fn();
      }
      function tabClass(n) {
        const t = types.value[n];
        return "tab" + kindClass(t && t.kind);
      }
      function scrollToId(id, behavior = "smooth") {
        const el = typeof document !== "undefined" && document.getElementById(id);
        if (el && el.scrollIntoView) el.scrollIntoView({ behavior, block: "start" });
      }
      const hashNav = useHashNav(Vue, {
        onHash: raw => {
          if (!raw) return;
          if (raw.startsWith("type-")) {
            const n = raw.slice(5);
            if (!types.value[n]) return;
            const sec = sections.value.find(s => s.expands.some(e => e.name === n && e.withId));
            if (sec) {
              if (sec.closed) collapse.setOpen(sec.key);
              afterTick(() => scrollToId("type-" + n, "auto"));
            } else {
              tabs.open(n);
            }
          } else if (raw.startsWith("op-")) {
            const opName = raw.slice(3);
            const sec = sections.value.find(s => s.ops.some(o => o.name === opName));
            if (sec && sec.closed) collapse.setOpen(sec.key);
            afterTick(() => scrollToId("op-" + opName, "auto"));
          }
        },
      });
      function openTab(n, ev) {
        tip.hide();
        if (ev && ev.defaultPrevented === false) {
          const local = typeof document !== "undefined" && document.getElementById("type-" + n);
          if (local && !ev.metaKey && !ev.ctrlKey) {
            const sec = sections.value.find(s => s.expands.some(e => e.name === n && e.withId));
            if (sec && sec.closed) {
              ev.preventDefault && ev.preventDefault();
              collapse.setOpen(sec.key);
              if (overlay.value) tabs.closeAll();
              hashNav.setHash("type-" + n);
              afterTick(() => scrollToId("type-" + n, "smooth"));
              return;
            }
            if (overlay.value) tabs.closeAll();
            return;
          }
          ev.preventDefault && ev.preventDefault();
        }
        tabs.open(n);
        hashNav.setHash("type-" + n);
      }
      function goOp(name, ev) {
        tip.hide();
        const sec = sections.value.find(s => s.ops.some(o => o.name === name));
        const wasClosed = !!(sec && sec.closed);
        if (wasClosed) {
          ev && ev.preventDefault && ev.preventDefault();
          collapse.setOpen(sec.key);
        }
        if (overlay.value) tabs.closeAll();
        if (wasClosed) {
          hashNav.setHash("op-" + name);
          afterTick(() => scrollToId("op-" + name, "smooth"));
        } else {
          scrollToId("op-" + name, "smooth");
        }
      }
      function onResize(w) { paneW.value = w; }
      function onCommit(w) { persist.writeText(API_PANE_KEY, w); }
      function showTip(n, el) { tip.show({ payload: n, anchor: el, kind: "type" }); }
      function isEditable(el) {
        if (!el) return false;
        const t = el.tagName;
        return t === "INPUT" || t === "TEXTAREA" || t === "SELECT" || !!el.isContentEditable;
      }
      function onKeydown(ev) {
        if (ev.key === "Escape") {
          if (tip.tip.show) { tip.hide(); return; }
          if (overlay.value && tabs.hasTabs.value) { tabs.closeAll(); return; }
          const ae = typeof document !== "undefined" && document.activeElement;
          if (ae && ae.id === "search" && ae.blur) ae.blur();
          return;
        }
        if (ev.key === "/" && !ev.ctrlKey && !ev.metaKey && !ev.altKey && !isEditable(ev.target)) {
          const el = typeof document !== "undefined" && document.getElementById("search");
          if (el && el.focus) {
            ev.preventDefault();
            el.focus();
            if (el.select) el.select();
          }
        }
      }
      onMounted(() => {
        listen(typeof window !== "undefined" ? window : null, "resize", () => {
          paneW.value = clampApiPane(paneW.value, viewport.value, { overlay: overlay.value });
        });
        listen(typeof window !== "undefined" ? window : null, "keydown", onKeydown);
      });
      const tipShow = computed(() => tip.tip.show);
      return {
        types, ops, filter, sections, empty, brand, stats, tabs, paneW, overlay, tip, tipView, tipShow,
        tabList: tabs.tabs, activeTab: tabs.active, hasTabs: tabs.hasTabs,
        tabClass, openTab, goOp, onResize, onCommit, showTip, collapse, KIND_LABEL,
        tipStyle: tip.style,
      };
    },
    template: `<div class="api-root" :class="{ 'is-overlay': overlay }" style="display:flex;min-height:100vh;flex:1;">
      <main id="main">
        <api-toolbar v-model="filter" :brand="brand" :stats="stats"></api-toolbar>
        <div class="wrap" id="list">
          <div v-if="empty" class="list-empty">没有匹配项</div>
          <api-domain-section v-for="sec in sections" :key="sec.key" :sec="sec" :types="types" @toggle="collapse.toggle" @open-type="openTab" @tip="showTip" @tip-hide="tip.hideSoon"></api-domain-section>
        </div>
      </main>
      <div class="api-scrim" :class="{ 'is-on': overlay && hasTabs }" @click="tabs.closeAll()"></div>
      <eih-side-pane :shown="hasTabs" :width="paneW" kind="api" :overlay="overlay" @resize="onResize" @commit="onCommit">
        <template #tabs>
          <eih-tab-strip :tabs="tabList" :active="activeTab" :tab-class="tabClass" @select="tabs.select" @close="tabs.close"></eih-tab-strip>
        </template>
        <api-type-detail v-if="activeTab && types[activeTab]" :name="activeTab" :types="types" :ops="ops" @open-type="openTab" @go-op="goOp" @tip="showTip" @tip-hide="tip.hideSoon"></api-type-detail>
      </eih-side-pane>
      <eih-tooltip :show="tipShow" :style-pos="tipStyle" :measure-ref="tip.bindBox" @enter="tip.cancel" @leave="tip.hideSoon">
        <template v-if="tipView">
          <div class="tp-head"><span :class="tipView.cls">{{ tipView.kind }}</span><b>{{ tipView.name }}</b></div>
          <sdl-highlight class="tp-sdl" :source="tipView.sdl" :types="types" :interactive="false"></sdl-highlight>
          <div v-if="tipView.description" class="tp-foot">{{ tipView.description }}</div>
        </template>
      </eih-tooltip>
    </div>`,
  };
}
