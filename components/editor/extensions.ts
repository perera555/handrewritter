import { Extension, Node, mergeAttributes } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { SinglishTyper } from "@/lib/shared/singlish";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    pageBreak: { setPageBreak: () => ReturnType };
    blockStyle: {
      setBlockLineHeight: (value: string | null) => ReturnType;
      setBlockSpacing: (value: string | null) => ReturnType;
    };
  }
}

/** Forced page break: <div data-page-break="true">, honoured by PDF, print and DOCX export. */
export const PageBreak = Node.create({
  name: "pageBreak",
  group: "block",
  atom: true,
  selectable: true,
  parseHTML: () => [{ tag: "div[data-page-break]" }],
  renderHTML: ({ HTMLAttributes }) => ["div", mergeAttributes(HTMLAttributes, { "data-page-break": "true" })],
  addCommands() {
    return {
      setPageBreak:
        () =>
        ({ chain }) =>
          chain().insertContent({ type: this.name }).insertContent({ type: "paragraph" }).run(),
    };
  },
  addKeyboardShortcuts() {
    return { "Mod-Enter": () => this.editor.commands.setPageBreak() };
  },
});

/** Line spacing and space-after for paragraphs and headings, stored as inline styles. */
export const BlockStyle = Extension.create({
  name: "blockStyle",
  addGlobalAttributes() {
    return [
      {
        types: ["paragraph", "heading"],
        attributes: {
          lineHeight: {
            default: null,
            parseHTML: (el) => el.style.lineHeight || null,
            renderHTML: (attrs) => (attrs.lineHeight ? { style: `line-height: ${attrs.lineHeight}` } : {}),
          },
          spacingAfter: {
            default: null,
            parseHTML: (el) => el.style.marginBottom || null,
            renderHTML: (attrs) => (attrs.spacingAfter ? { style: `margin-bottom: ${attrs.spacingAfter}` } : {}),
          },
        },
      },
    ];
  },
  addCommands() {
    const set =
      (attr: string) =>
      (value: string | null) =>
      ({ commands }: { commands: { updateAttributes: (t: string, a: Record<string, unknown>) => boolean } }) =>
        ["paragraph", "heading"].map((t) => commands.updateAttributes(t, { [attr]: value })).some(Boolean);
    return {
      setBlockLineHeight: set("lineHeight"),
      setBlockSpacing: set("spacingAfter"),
    };
  },
});

export type SinglishStorage = { enabled: boolean; typer: SinglishTyper };

/** Phonetic Singlish typing: Roman letters become Sinhala while you type. */
export const Singlish = Extension.create<object, SinglishStorage>({
  name: "singlish",
  addStorage: () => ({ enabled: false, typer: new SinglishTyper() }),
  addProseMirrorPlugins() {
    const storage = this.storage;
    return [
      new Plugin({
        key: new PluginKey("singlish"),
        props: {
          handleKeyDown(view, event) {
            if (!storage.enabled || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return false;
            const { from, to } = view.state.selection;
            let r = null;
            if (event.key === "Backspace") r = storage.typer.backspace(from, to);
            else if (event.key.length === 1) r = storage.typer.key(event.key, from, to);
            else storage.typer.reset();
            if (!r) return false;
            view.dispatch(view.state.tr.insertText(r.text, r.from, r.to).scrollIntoView());
            return true;
          },
          handleClick() {
            storage.typer.reset();
            return false;
          },
        },
      }),
    ];
  },
});
