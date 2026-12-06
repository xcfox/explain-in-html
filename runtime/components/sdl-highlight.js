import { tokenizeSDL } from "../../core/highlight.js";

export const tag = "sdl-highlight";
export const name = "SdlHighlight";

export function define(Vue) {
  const { computed } = Vue;
  return {
    name,
    props: {
      source: { type: String, default: "" },
      types: { type: Object, default: () => ({}) },
      selfType: { type: String, default: "" },
      interactive: { type: Boolean, default: true },
    },
    emits: ["open-type", "tip", "tip-hide"],
    setup(props, { emit }) {
      const tokens = computed(() => tokenizeSDL(props.source, props.types));
      function onType(e, typ) {
        if (!props.interactive || !typ) return;
        emit("tip-hide");
        emit("open-type", typ, e);
      }
      function onEnter(e, typ) {
        if (!props.interactive || !typ || typ === props.selfType) return;
        emit("tip", typ, e.currentTarget);
      }
      function onLeave() {
        if (!props.interactive) return;
        emit("tip-hide");
      }
      return { tokens, onType, onEnter, onLeave };
    },
    template: `<pre class="sdl"><template v-for="(tok, i) in tokens" :key="i"><a v-if="interactive && tok.href" class="tk-type" :href="tok.href" @click="onType($event, tok.name)" @mouseenter="onEnter($event, tok.name)" @mouseleave="onLeave">{{ tok.text }}</a><span v-else-if="interactive && tok.refType && tok.refType !== selfType" class="tk-field tk-ref" @mouseenter="onEnter($event, tok.refType)" @mouseleave="onLeave">{{ tok.text }}</span><span v-else-if="tok.cls" :class="tok.cls">{{ tok.text }}</span><template v-else>{{ tok.text }}</template></template></pre>`,
  };
}
