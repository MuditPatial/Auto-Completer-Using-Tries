# SmartSearch — Trie-Powered Autocomplete Visualizer

A lightning-fast, client-side autocomplete search tool powered by a **Trie (Prefix Tree)** data structure. Watch every keystroke traverse the tree nodes in real time, serving instant suggestions over massive datasets with guaranteed $O(k)$ time complexity.

🔗 **Live Demo:** [https://auto-completer-using-tries.onrender.com](https://auto-completer-using-tries.onrender.com)

---

## Features

- **Massive Datasets:** Autocomplete lookup over **33,000+ world cities** and **36,000+ movies** completely in the browser.
- **Real-Time Trie Traversal:** A live visualizer displaying the exact path traversal (`root → T → O → K → Y → O`) and child branches for any active keystroke.
- **Microsecond Metrics:** Shows performance metrics (lookup time in microseconds, number of results, total nodes indexed).
- **Clean Human-Centered Design:** A calm, uncluttered layout with a light color scheme, responsive columns, quick-try chips, and recent searches.
- **Category Filtering:** Dynamically rebuilds sub-Tries based on selected categories (e.g., filter cities by country or movies by genre).
- **Smart History & Selection:** Pick items to add to a selected tags area, and keep track of your search history.

---

## How it Works (Under the Hood)

Standard database searches (like SQL `LIKE` or regex matches) have a complexity of $O(N \cdot M)$ where $N$ is the number of records. As the dataset grows, lookup times slow down.

This project implements a **Trie (Prefix Tree)** in Vanilla JavaScript:
1. **Search Complexity:** $O(k)$ where $k$ is the length of your query.
2. **Efficiency:** Searching through 330 or 330,000 records takes the **same microsecond speed** because the path depth is bounded only by the search query length, not the dataset size.
3. **Traversal:** When you type, the search function walks down the Trie from the `root` through the characters you typed, then uses a fast Depth-First Search (DFS) to gather the top suggestions from that node.

---

## Directory Structure

```files
autoComplete/
├── data/
│   ├── cities.txt       # 33,000+ world cities (City\nSubcountry, Country)
│   └── movies.txt       # 36,000+ movies (Title\nGenre · Year)
├── app.js               # Trie logic, data loaders, state & rendering
├── index.html           # Main layout & visual structures
├── style.css            # Custom CSS styles (clean, human-centered theme)
└── README.md            # This documentation
```

---

## Getting Started Locally

Because the browser loads the datasets (`cities.txt` and `movies.txt`) using JavaScript `fetch` requests, you must serve the files through a local HTTP server to avoid CORS (Cross-Origin Resource Sharing) blocks.

### Quick Start:

1. **Open your terminal** and navigate to the project directory:
   ```bash
   cd autoComplete
   ```

2. **Start a local server** (Python is pre-installed on most systems):
   ```bash
   python -m http.server 8081
   ```

3. **Visit the application** in your web browser:
   * URL: **[http://localhost:8081](http://localhost:8081)**

---

## Future Enhancements

- **Fuzzy Search (Levenshtein Distance):** Introduce typo tolerance so searching for `Mumbay` still successfully recommends `Mumbai`.
- **Interactive SVG Tree Graph:** Render a dynamic 2D visual layout of the active Trie branch.
- **Inline Ghost Text:** Automatically show the top recommendation as light gray inline placeholder text inside the input box (autocomplete on `Tab`).
