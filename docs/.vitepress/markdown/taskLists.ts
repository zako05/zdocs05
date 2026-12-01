import type { MarkdownRenderer } from 'vitepress'

/**
 * Transforms GFM task list items (`- [ ]` / `- [x]`) into interactive
 * checkboxes handled by `ChecklistSync.vue`.
 */
export function taskListsPlugin(md: MarkdownRenderer): void {
  md.core.ruler.after('inline', 'zdocs-task-lists', (state) => {
    const tokens = state.tokens
    const openLists: number[] = []

    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i]
      if (token.type === 'bullet_list_open') {
        openLists.push(i)
        continue
      }
      if (token.type === 'bullet_list_close') {
        openLists.pop()
        continue
      }

      if (
        token.type === 'inline' &&
        i >= 2 &&
        tokens[i - 1].type === 'paragraph_open' &&
        tokens[i - 2].type === 'list_item_open' &&
        token.children &&
        token.children.length > 0 &&
        token.children[0].type === 'text'
      ) {
        const firstText = token.children[0].content
        const match = /^\[([ xX])\]\s+/.exec(firstText)
        if (!match) continue

        const checked = match[1].toLowerCase() === 'x'
        token.children[0].content = firstText.slice(match[0].length)

        const checkbox = new state.Token('html_inline', '', 0)
        checkbox.content = `<input type="checkbox" class="zdocs-task-checkbox" data-default-checked="${checked ? 'true' : 'false'}"${checked ? ' checked' : ''} />`
        token.children.unshift(checkbox)

        tokens[i - 2].attrJoin('class', 'task-list-item')
        const parentListIdx = openLists[openLists.length - 1]
        if (parentListIdx !== undefined) {
          tokens[parentListIdx].attrJoin('class', 'contains-task-list')
        }
      }
    }
  })
}
