# Categories

Categories organize transactions and items into a hierarchical tree. The hierarchy is stored using a **materialized path** — each category carries an ordered array of ancestor IDs (including itself) from root to leaf.

## Hierarchy Rules

- A category with `parentId: null` is a **root** category.
- Setting `parentId` to another category's ID makes it a child of that category.
- There is no hard depth limit, but typical usage is 2–3 levels (e.g., "Food" → "Groceries" → "Produce").
- A category **cannot** be its own parent.
- A category **cannot** be moved under one of its own descendants (cycle prevention).
- Deleting a category also deletes its entire subtree. Deletion is blocked if any category in the subtree has associated transactions, items, or budgets.

## Materialized Path

Each category stores a `path` array, e.g. `["root-id", "child-id", "grandchild-id"]`. This enables:

- **Ancestor lookups** — walk the path to find all parents.
- **Subtree queries** — `array-contains` on the path to find all descendants.
- **Display breadcrumbs** — resolve each ID in the path to its name.

When a category is renamed or reparented, paths are recomputed for the entire subtree and propagated to all associated transactions and items.

---

## POST /categories

Create a new category.

### Request Body

| Field | Type | Required | Default | Constraints |
|-------|------|----------|---------|-------------|
| `name` | `string` | yes | — | 1–100 characters |
| `parentId` | `string \| null` | no | `null` | UUID of parent category, or `null` for root |

### Example Request

```json
{
  "name": "Groceries",
  "parentId": "food-category-uuid"
}
```

### Response — `200 OK`

```json
{
  "data": {
    "id": "uuid",
    "name": "Groceries",
    "parentId": "food-category-uuid",
    "userId": "firebase-uid",
    "depth": 1,
    "path": ["food-category-uuid", "uuid"],
    "createdAt": "2025-01-15T00:00:00.000Z",
    "updatedAt": "2025-01-15T00:00:00.000Z"
  }
}
```

### Errors

| Code | When |
|------|------|
| `NOT_FOUND` | Specified `parentId` does not exist. |

---

## GET /categories

List all categories as a nested tree structure. Returns root categories with recursively nested `children`.

### Response — `200 OK`

```json
{
  "data": [
    {
      "id": "food-uuid",
      "name": "Food",
      "parentId": null,
      "depth": 0,
      "path": ["food-uuid"],
      "childCount": 2,
      "transactionCount": 5,
      "itemCount": 12,
      "hasBudget": true,
      "children": [
        {
          "id": "groceries-uuid",
          "name": "Groceries",
          "parentId": "food-uuid",
          "depth": 1,
          "path": ["food-uuid", "groceries-uuid"],
          "childCount": 0,
          "transactionCount": 3,
          "itemCount": 8,
          "hasBudget": false,
          "children": []
        }
      ]
    }
  ]
}
```

Each node includes usage statistics:

| Field | Type | Description |
|-------|------|-------------|
| `childCount` | `integer` | Number of direct children. |
| `transactionCount` | `integer` | Transactions directly assigned to this category (excluding itemized transactions). |
| `itemCount` | `integer` | Items directly assigned to this category. |
| `hasBudget` | `boolean` | Whether a budget exists targeting this specific category. |

---

## GET /categories/:id

Get a single category with its ancestors and direct children.

### Path Parameters

| Param | Type | Description |
|-------|------|-------------|
| `id` | `string` | Category ID (UUID). |

### Response — `200 OK`

```json
{
  "data": {
    "category": {
      "id": "groceries-uuid",
      "name": "Groceries",
      "parentId": "food-uuid",
      "depth": 1,
      "path": ["food-uuid", "groceries-uuid"],
      "childCount": 1,
      "transactionCount": 3,
      "itemCount": 8,
      "hasBudget": false
    },
    "ancestors": [
      {
        "id": "food-uuid",
        "name": "Food",
        "parentId": null,
        "depth": 0,
        "path": ["food-uuid"],
        "childCount": 2,
        "transactionCount": 5,
        "itemCount": 12,
        "hasBudget": true
      }
    ],
    "children": [
      {
        "id": "produce-uuid",
        "name": "Produce",
        "parentId": "groceries-uuid",
        "depth": 2,
        "path": ["food-uuid", "groceries-uuid", "produce-uuid"],
        "childCount": 0,
        "transactionCount": 0,
        "itemCount": 3,
        "hasBudget": false
      }
    ]
  }
}
```

---

## PATCH /categories/:id

Update a category's name and/or parent. All fields are optional.

### Path Parameters

| Param | Type | Description |
|-------|------|-------------|
| `id` | `string` | Category ID (UUID). |

### Request Body

| Field | Type | Constraints |
|-------|------|-------------|
| `name` | `string` | 1–100 characters |
| `parentId` | `string \| null` | UUID of new parent, or `null` to make root |

### Response — `200 OK`

Returns the updated category document.

### Side Effects

When `name` or `parentId` changes:

1. The `path` and `depth` of the category and its entire subtree are recomputed.
2. The `categoryPath` (human-readable name breadcrumbs) on all associated transactions and items is updated.

### Errors

| Code | When |
|------|------|
| `NOT_FOUND` | Category or specified parent does not exist. |
| `VALIDATION_ERROR` | Category set as its own parent. |
| `VALIDATION_ERROR` | Moving a category under one of its own descendants (would create a cycle). |

---

## DELETE /categories/:id

Delete a category and its entire subtree.

### Path Parameters

| Param | Type | Description |
|-------|------|-------------|
| `id` | `string` | Category ID (UUID). |

### Response — `200 OK`

```json
{
  "data": {
    "deleted": true
  }
}
```

### Errors

| Code | When |
|------|------|
| `NOT_FOUND` | Category does not exist. |
| `CONFLICT` | Category or any descendant is still in use (has transactions, items, or budgets). The error `details` include counts: `{ transactionCount, itemCount, budgetCount }`. |
