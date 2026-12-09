---
description: 8-week HackerRank JavaScript Intermediate & Data Structures/Algorithms study plan with curated challenges, MDN references, and Vitest testing/benchmarking workflow.
---

# HackerRank: JavaScript Intermediate Study Plan

> **Goal**: Build solid JavaScript fundamentals, Data Structures & Algorithms fluency, and timed problem-solving speed for technical interviews and HackerRank's **JavaScript (Basic & Intermediate)** and **Problem Solving** certifications.
>
> **Profile**: [hackerrank.com/profile/zako05](https://www.hackerrank.com/profile/zako05)
>
> **Companion Course**: [Frontend Masters — The Last Algorithms Course You'll Need](https://frontendmasters.com/courses/algorithms/) (ThePrimeagen — free)

---

## Setup & Practice Repo
> **[HKR Algorithms (`hkr-algorithms`)](https://github.com/zako05/hkr-algorithms)** · [Live Side-by-Side Viewer ↗](https://zako05.github.io/hkr-algorithms/)

- [ ] Refresh memory on the existing repo structure and exercises
- [ ] Check out the Markdown format — decide whether to continue there or track everything here in `zdocs05`
- [ ] Standardize local workflow per challenge: implement in TS/JS → write edge-case unit tests with [Vitest](https://vitest.dev/) → benchmark with `vitest bench` → refactor & review Big-O

---

## Week 1–2: Foundations — Data Structures, Sorting & Search
> **Focus**: Core JS syntax, Arrays & Objects, Big-O notation, basic Searching & Sorting, Linked Lists, Stacks, and Queues.

### Concepts to Review
- [ ] Review JavaScript syntax, data types, operators, control flow, functions, and lexical scope
- [ ] Practice Array & Object manipulation methods (`map`, `filter`, `reduce`, destructuring, iteration)
- [ ] Searching algorithms: Linear Search `O(n)` vs. Binary Search `O(log n)`
- [ ] Sorting algorithms & Big-O: Bubble Sort, Insertion Sort, Merge Sort, Quick Sort, Counting Sort
- [ ] Linked Lists (singly & doubly): insertion, deletion, traversal, two-pointer techniques
- [ ] Stacks (LIFO) & Queues (FIFO): implement using arrays or linked lists

### HackerRank: Data Structures (Easy) — Arrays & Linked Lists
> [Filtered Domain Link](https://www.hackerrank.com/domains/data-structures?filters[difficulty][]=easy&filters[subdomains][]=arrays&filters[subdomains][]=linked-lists)

- [x] [Arrays - DS](https://www.hackerrank.com/challenges/arrays-ds/problem)
- [x] [2D Array - DS](https://www.hackerrank.com/challenges/2d-array/problem)
- [x] [Dynamic Array](https://www.hackerrank.com/challenges/dynamic-array/problem)
  - [x] Pass the challenge
  - [x] Vitest: Add unit tests
  - [ ] Vitest: Add benchmarking (`vitest bench`)
  - [ ] Review & improve time/space complexity
- [ ] [Left Rotation](https://www.hackerrank.com/challenges/array-left-rotation/problem)
- [ ] [Print the Elements of a Linked List](https://www.hackerrank.com/challenges/print-the-elements-of-a-linked-list/problem)
- [ ] [Insert a node at the head of a linked list](https://www.hackerrank.com/challenges/insert-a-node-at-the-head-of-a-linked-list/problem)
- [ ] [Delete a Node](https://www.hackerrank.com/challenges/delete-a-node-from-a-linked-list/problem)
- [ ] [Print in Reverse](https://www.hackerrank.com/challenges/print-the-elements-of-a-linked-list-in-reverse/problem)
- [ ] [Compare two linked lists](https://www.hackerrank.com/challenges/compare-two-linked-lists/problem)
- [ ] [Get Node Value](https://www.hackerrank.com/challenges/get-the-value-of-the-node-at-a-specific-position-from-the-tail/problem)
- [ ] [Find Merge Point of Two Lists](https://www.hackerrank.com/challenges/find-the-merge-point-of-two-joined-linked-lists/problem)

### HackerRank: Algorithms (Easy) — Sorting & Search
> [Filtered Domain Link](https://www.hackerrank.com/domains/algorithms?filters[difficulty][]=easy&filters[subdomains][]=arrays-and-sorting&filters[subdomains][]=search)

- [ ] [Intro to Tutorial Challenges](https://www.hackerrank.com/challenges/tutorial-intro/problem)
- [ ] [Big Sorting](https://www.hackerrank.com/challenges/big-sorting/problem)
- [ ] [Insertion Sort - Part 1](https://www.hackerrank.com/challenges/insertionsort1/problem)
- [ ] [Insertion Sort - Part 2](https://www.hackerrank.com/challenges/insertionsort2/problem)
- [ ] [Correctness and the Loop Invariant](https://www.hackerrank.com/challenges/correctness-invariant/problem)
- [ ] [Running Time of Algorithms](https://www.hackerrank.com/challenges/runningtime/problem)
- [ ] [Quicksort 1 - Partition](https://www.hackerrank.com/challenges/quicksort1/problem)
- [ ] [Counting Sort 1](https://www.hackerrank.com/challenges/countingsort1/problem)
- [ ] [Counting Sort 2](https://www.hackerrank.com/challenges/countingsort2/problem)
- [ ] [Closest Numbers](https://www.hackerrank.com/challenges/closest-numbers/problem)
- [ ] [Find the Median](https://www.hackerrank.com/challenges/find-the-median/problem)
- [ ] [Missing Numbers](https://www.hackerrank.com/challenges/missing-numbers/problem)
- [ ] [Sherlock and Array](https://www.hackerrank.com/challenges/sherlock-and-array/problem)

### Required JS Skills Checklist
- [ ] **[Array Manipulation](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array)**
  - [ ] Core iteration: [`forEach()`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/forEach), [`map()`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/map), [`filter()`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/filter), [`reduce()`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/reduce), [`reduceRight()`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/reduceRight)
  - [ ] Modification (mutating vs. non-mutating): [`push()`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/push), [`pop()`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/pop), [`shift()`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/shift), [`unshift()`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/unshift), [`splice()`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/splice), [`slice()`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/slice)
  - [ ] Searching & finding: [`indexOf()`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/indexOf), [`lastIndexOf()`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/lastIndexOf), [`find()`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/find), [`findIndex()`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/findIndex), [`includes()`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/includes)
  - [ ] Sorting, merging & utilities: [`concat()`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/concat), [`join()`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/join), [`sort()`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/sort) *(remember numeric comparator `(a, b) => a - b`!)*, [`reverse()`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/reverse), [`Array.from()`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/from), [`Array.fromAsync()`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/fromAsync)
  - [ ] Math & bitwise operators used in challenges: [Bitwise XOR (`^`)](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/Bitwise_XOR), [Remainder (`%`)](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/Remainder)
- [ ] **[Object, `Map` & `Set` Manipulation](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Object)**
  - [ ] Property access (dot vs. bracket, optional chaining `?.`, nullish coalescing `??`)
  - [ ] Object iteration (`Object.keys`, `Object.values`, `Object.entries`, `Object.fromEntries`)
  - [ ] Destructuring & rest/spread (`{ a, ...rest }`)
  - [ ] Know when to use [`Map`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Map) & [`Set`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Set) over plain objects for `O(1)` lookups and frequency counters

---

## Week 3: Intermediate JS + Greedy, Recursion & Dynamic Programming
> **Focus**: Core JavaScript internals tested in HackerRank JS Intermediate (closures, prototypes, async JS) paired with Greedy, Recursion, and DP challenges.

### Core Intermediate JavaScript
- [ ] [MDN: Closures](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Closures) — lexical environment, private state, memoization, currying
- [ ] [MDN: Inheritance and the Prototype Chain](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Inheritance_and_the_prototype_chain) — `Object.create`, `new`, `class` syntax vs. prototypes, `this` binding (`call`, `apply`, `bind`)
- [ ] [MDN: Promises & `async`/`await`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Using_promises) — `Promise.all`, `Promise.allSettled`, `Promise.race`, error handling
- [ ] [MDN: The Event Loop](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Event_loop) — call stack, microtask queue (Promises) vs. macrotask queue (`setTimeout`)

### HackerRank: Greedy, Recursion & Dynamic Programming (Easy–Medium)
> [Filtered Domain Link](https://www.hackerrank.com/domains/algorithms?filters[subdomains][]=greedy&filters[subdomains][]=recursion&filters[subdomains][]=dynamic-programming&filters[difficulty][]=easy&filters[difficulty][]=medium)

- [ ] [The Power Sum](https://www.hackerrank.com/challenges/the-power-sum/problem) *(Medium — Recursion)*
- [ ] [Recursive Digit Sum](https://www.hackerrank.com/challenges/recursive-digit-sum/problem) *(Medium — Recursion)*
- [ ] [Crossword Puzzle](https://www.hackerrank.com/challenges/crossword-puzzle/problem) *(Medium — Backtracking)*
- [ ] [The Coin Change Problem](https://www.hackerrank.com/challenges/coin-change/problem) *(Medium — DP)*
- [ ] [Equal](https://www.hackerrank.com/challenges/equal/problem) *(Medium — DP)*
- [ ] [Fibonacci Modified](https://www.hackerrank.com/challenges/fibonacci-modified/problem) *(Medium — DP + `BigInt`)*
- [ ] [Luck Balance](https://www.hackerrank.com/challenges/luck-balance/problem) *(Easy — Greedy)*
- [ ] [Greedy Florist](https://www.hackerrank.com/challenges/greedy-florist/problem) *(Medium — Greedy)*
- [ ] [Max Min](https://www.hackerrank.com/challenges/angry-children/problem) *(Medium — Greedy / Sliding Window)*

---

## Week 4: Algorithmic Patterns & Problem Solving
> **Focus**: Recognize reusable patterns instead of memorizing individual solutions. Most Medium interview questions reduce to one of these 6 patterns.

- [ ] **Hash Maps & Frequency Counters** (`O(n)` instead of nested `O(n²)` loops):
  - [ ] [Hash Tables: Ransom Note](https://www.hackerrank.com/challenges/ctci-ransom-note/problem)
  - [ ] [Two Strings](https://www.hackerrank.com/challenges/two-strings/problem)
  - [ ] [Sherlock and Anagrams](https://www.hackerrank.com/challenges/sherlock-and-anagrams/problem) *(Medium)*
- [ ] **Two Pointers & Sliding Window**:
  - [ ] [Pairs](https://www.hackerrank.com/challenges/pairs/problem) *(Medium)*
  - [ ] [Subarray Division](https://www.hackerrank.com/challenges/the-birthday-bar/problem) *(Easy — fixed sliding window)*
- [ ] **Stacks & Queues**:
  - [ ] [Balanced Brackets](https://www.hackerrank.com/challenges/balanced-brackets/problem) *(Medium)*
  - [ ] [Queue using Two Stacks](https://www.hackerrank.com/challenges/queue-using-two-stacks/problem) *(Medium)*
- [ ] **Trees & Traversal (DFS / BFS)**:
  - [ ] [Tree: Height of a Binary Tree](https://www.hackerrank.com/challenges/tree-height-of-a-binary-tree/problem)
  - [ ] [Tree: Level Order Traversal](https://www.hackerrank.com/challenges/tree-level-order-traversal/problem) *(BFS with a queue)*
  - [ ] [Binary Search Tree: Lowest Common Ancestor](https://www.hackerrank.com/challenges/binary-search-tree-lowest-common-ancestor/problem)

---

## Week 5–6: HackerRank Certification Prep & Refinement
> **Focus**: Time-boxed problem solving, edge-case discipline, and passing HackerRank's official skills certifications.

- [ ] Complete [HackerRank: 10 Days of JavaScript](https://www.hackerrank.com/domains/tutorials/10-days-of-javascript) *(skim basics, focus on closures, classes, bitwise, async)*
- [ ] Take [HackerRank: JavaScript (Basic) Certification](https://www.hackerrank.com/skills-verification/javascript_basic)
- [ ] Take [HackerRank: JavaScript (Intermediate) Certification](https://www.hackerrank.com/skills-verification/javascript_intermediate)
- [ ] Take [HackerRank: Problem Solving (Basic) Certification](https://www.hackerrank.com/skills-verification/problem_solving_basic)
- [ ] Optional: [Node (Basic)](https://www.hackerrank.com/skills-verification/nodejs_basic) · [Frontend Developer (React)](https://www.hackerrank.com/skills-verification/frontend_developer_react)
- [ ] Refinement drill on 5 previously solved Medium challenges:
  - [ ] Re-solve without looking at old code under a 30-minute timer
  - [ ] Verify edge cases: empty input, single element, negative numbers, duplicates, huge integers (`BigInt` / `Number.MAX_SAFE_INTEGER`)
  - [ ] Compare brute-force vs. optimized implementation using `vitest bench`

---

## Week 7–8 (Optional): Mock Interviews & Advanced Topics
> **Focus**: Interview communication (thinking out loud, stating Big-O before coding) and advanced structures when targeting Senior/Staff roles.

- [ ] **Graphs (BFS / DFS / Connected Components)**:
  - [ ] [BFS: Shortest Reach in a Graph](https://www.hackerrank.com/challenges/ctci-bfs-shortest-reach/problem)
  - [ ] [Roads and Libraries](https://www.hackerrank.com/challenges/torque-and-development/problem)
- [ ] **Heaps & Tries**:
  - [ ] [QHEAP1](https://www.hackerrank.com/challenges/qheap1/problem) *(Min-Heap)*
  - [ ] [Contacts](https://www.hackerrank.com/challenges/contacts/problem) *(Trie / Prefix Tree)*
- [ ] Work through selected problems from [HackerRank: Interview Preparation Kit](https://www.hackerrank.com/interview/interview-preparation-kit)
- [ ] Run 2–3 timed 45-minute mock sessions (clarify constraints → state brute force → optimize → trace edge cases → code cleanly)

---

## Resources

- [Frontend Masters — The Last Algorithms Course You'll Need](https://frontendmasters.com/courses/algorithms/)
- [MDN — Standard Built-in Objects](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects)
- [JS Built-in Array Methods & Use Cases (Medium)](https://medium.com/@charlesbest8/javascript-built-in-array-loop-methods-and-their-best-use-cases-fd41bc5809a)
- [HackerRank — Interview Preparation Kit](https://www.hackerrank.com/interview/interview-preparation-kit)
- [HackerRank — 1 Month Preparation Kit](https://www.hackerrank.com/interview/preparation-kits/one-month-preparation-kit/one-month-week-one/challenges)
- [HackerRank — 7 JS Interview Questions Developers Should Know](https://www.hackerrank.com/blog/javascript-interview-questions-developers-should-know/)
- [HackerRank — Skills Certification](https://www.hackerrank.com/skills-verification)
- [Big-O Cheat Sheet](https://www.bigocheatsheet.com/)
