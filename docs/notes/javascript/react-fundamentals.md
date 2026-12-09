---
description: Complete modern React refresher from first principles — JSX, components, props, state, events, lists, conditional rendering, useEffect, useRef, useMemo, and custom hooks.
---

# React Fundamentals Refresher

## 1. The Core Mental Model: `UI = f(state)`

In vanilla JS / jQuery, you manually mutate the DOM (`button.classList.add('active')`, `div.innerText = ...`).

In **React**, you **never manually edit DOM nodes**. Instead, you describe *what the UI should look like for a given state*:

```
State changes (setState) ──▶ React re-runs your component function ──▶ React diffs Virtual DOM ──▶ Updates only changed DOM nodes
```

Think of every React component as a **plain JavaScript function** that takes **props** (inputs) and returns **JSX** (UI description).

---

## 2. JSX Rules (HTML-like Syntax in JS)

JSX compiles to `React.createElement(...)` calls. Five rules to remember:

1. **Return a single root element** (or wrap siblings in a Fragment `<>...</>`).
2. **Use `className` instead of `class`** (and `htmlFor` instead of `for`).
3. **Curly braces `{ ... }` embed any JS expression** (variables, ternaries, `.map()` — *not* `if`/`for` statements).
4. **All tags must close** (`<input />`, `<br />`, `<img />`).
5. **CamelCase event & DOM attributes**: `onClick`, `onChange`, `tabIndex`.

---

## 3. Components & Props (Data Flows Down)

A component is a **PascalCase** function (`Sidebar`, `CodePanel`). **Props** are read-only inputs passed from parent → child.

```jsx
// Child component receives props via destructuring
function CodePanel({ title, code }) {
  return (
    <section>
      <h2>{title}</h2>
      <pre><code>{code}</code></pre>
    </section>
  )
}

// Parent passes props down
function App() {
  return <CodePanel title="My Solution" code="function add(a, b) { return a + b }" />
}
```

- **Special `children` prop**: Anything placed between `<Card>...</Card>` tags arrives as `props.children`.
- **Props are read-only**: A child never mutates its props; to tell the parent something happened, the parent passes a **callback prop** (e.g., `onSelect={(id) => setSelectedId(id)}`).

---

## 4. State (`useState`) — Component Memory

Local variables reset on every re-render. **`useState`** gives a component memory that **triggers a re-render** when updated.

```jsx
import { useState } from 'react'

function Counter() {
  const [count, setCount] = useState(0) // [currentValue, setter]

  return (
    <button onClick={() => setCount((prev) => prev + 1)}>
      Clicked {count} times
    </button>
  )
}
```

**Golden rules of state**:
- **Never mutate state directly**: don't do `items.push(x)` or `obj.name = 'a'`. Always pass a new value/copy (`setItems([...items, x])`, `setObj({ ...obj, name: 'a' })`).
- **Lift state up**: When two sibling components (e.g., `Sidebar` and `CodePanel`) need the same state (`selectedId`), put `useState` in their **closest common parent** (`App`) and pass `selectedId` + `setSelectedId` down as props.
- **Don't put derived values in `useState`**: If you have `selectedId` and `algorithms`, compute `const selectedAlgo = algorithms.find((a) => a.id === selectedId)` directly during render—no extra `useState` needed!

---

## 5. Lists, Keys & Conditional Rendering

### Rendering Lists (`.map()` + `key`)
```jsx
<ul>
  {algorithms.map((algo) => (
    <li key={algo.id}>
      <button onClick={() => onSelect(algo.id)}>{algo.title}</button>
    </li>
  ))}
</ul>
```
Always provide a stable, unique **`key`** (like `algo.id`) so React knows which item changed/moved. Avoid array index keys if the list can filter or reorder.

### Conditional Rendering
```jsx
// 1. Early return (cleanest for empty/loading states)
if (!algo) return <p>Select a challenge.</p>

// 2. Ternary (A or B)
{algo.aiCode ? <CodePanel title="AI" code={algo.aiCode} /> : <p>No AI solution yet</p>}

// 3. Logical && (render or nothing — avoid `count && ...` when count can be 0!)
{algo.benchCode && <BenchmarkTab code={algo.benchCode} />}
```

---

## 6. Side Effects (`useEffect`)

A **side effect** is anything that synchronizes your component with something *outside* React: `fetch()`, `localStorage`, `window.addEventListener`, timers, or third-party DOM libraries like `Prism.highlightElement()`.

```jsx
import { useEffect } from 'react'

useEffect(() => {
  // Runs AFTER React commits to the DOM
  const onHashChange = () => setHash(window.location.hash)
  window.addEventListener('hashchange', onHashChange)

  // Optional cleanup: runs before the next effect or when component unmounts
  return () => window.removeEventListener('hashchange', onHashChange)
}, []) // Dependency array
```

| Dependency array | When it runs |
| --- | --- |
| `[]` (empty) | Once on mount (and cleanup on unmount) |
| `[a, b]` | On mount + whenever `a` or `b` changes |
| *(omitted)* | After **every** render (rarely what you want!) |

> **Rule of thumb**: Don't use `useEffect` for transforming data or handling user clicks—calculate derived data directly during render, and run click logic inside `onClick` handlers.

---

## 7. `useRef`, `useMemo` & Custom Hooks

- **`useRef(initialValue)`**: Returns `{ current }` that **persists across renders without causing re-renders**. Main uses:
  1. Accessing a real DOM element (`<code ref={codeRef}>` → `Prism.highlightElement(codeRef.current)`).
  2. Storing a timer ID (`debounceRef.current = setTimeout(...)`).
- **`useMemo(() => expensiveCalc(list, query), [list, query])`**: Caches a computed value between renders until its dependencies change (useful for filtering/sorting large lists).
- **Custom Hooks (`useSomething`)**: Any function starting with `use` that bundles hooks into reusable logic:

  ```jsx
  function useHashSlug(defaultSlug) {
    const [slug, setSlug] = useState(
      () => window.location.hash.replace(/^#\/?/, '') || defaultSlug
    )
    useEffect(() => {
      const onChange = () => setSlug(window.location.hash.replace(/^#\/?/, '') || defaultSlug)
      window.addEventListener('hashchange', onChange)
      return () => window.removeEventListener('hashchange', onChange)
    }, [defaultSlug])
    return [slug, (next) => { window.location.hash = `#/${next}` }]
  }
  ```

---

## 8. Rules of Hooks (Non-Negotiable)

1. Only call hooks at the **top level** of a component or custom hook — **never** inside `if`, `for`, or nested callbacks.
2. Only call hooks from **React function components** or **custom hooks**.

---

## Resources

- [React Official Docs — Quick Start](https://react.dev/learn)
- [React Docs — Thinking in React](https://react.dev/learn/thinking-in-react) *(best 10-minute mental model read)*
- [React Docs — Managing State](https://react.dev/learn/managing-state)
- [React Docs — You Might Not Need an Effect](https://react.dev/learn/you-might-not-need-an-effect)
- [React Docs — Reusing Logic with Custom Hooks](https://react.dev/learn/reusing-logic-with-custom-hooks)
