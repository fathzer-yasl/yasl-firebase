# Reminder: plugging in another backend

The application only reaches the backend through `window.db` (see `web/public/db.js`, class `FireDB`). Another implementation, for instance REST services plus SSE or WebSockets, can replace it without changing the screens, as long as it honours the contract below.

## Contract

### Startup

`db.js` is a classic script (not a module) which must set `window.dbReady`: a promise that resolves once `window.db` is set and usable, and rejects if the backend can't be loaded. It can use `window.t()` to translate messages once the application is running.

### Data

```js
// A list
{ id, name, urgentEnabled, users: [email], guests: [email], list: [item] }
// An item (old items may have no id, see web/js/item-ops.js)
{ id, name, checked, urgent }
// A user
{ uid, email, displayName }
```

`users` holds everyone with access to the list, `guests` the ones among them who are not administrators.

### Methods

| Method | Expected behaviour |
|---|---|
| `register(appState)` | Calls `appState.setUser(user or null)` with the current state, then on each change. **Always asynchronously.** |
| `signInLabel` | Optional label of the sign-in button |
| `signIn()` | Starts the sign-in, and tells the user if it fails |
| `signout()` | Signs out |
| `getUserLists()` | Lists whose `users` contain the current user |
| `getList(id)` | The list plus an `onSnapshot` method, or `null` if not found |
| `list.onSnapshot(callback)` | Calls `callback(list)` with the current state, then on each change. Returns the unsubscribe function. |
| `createList(name)` | Creates an empty list owned by the current user, returns its id |
| `duplicateList(list)` | Creates a copy (name, items, `urgentEnabled`) owned by the current user only, returns its id |
| `updateList({ id, ...fields })` | Writes only the given fields |
| `deleteList(id)` | Deletes the list |
| `addMembers(id, { users, guests })` | Adds emails (both fields optional), atomically |
| `removeMembers(id, { users, guests })` | Removes emails (both fields optional), atomically |
| `changeItems(id, change)` | Modifies the items without losing concurrent changes, see below |

All methods reading or writing data return promises, rejected on failure.

### `changeItems`

`change` is a function: it receives the items as currently stored and returns `{ items }` (to store), `{ conflict }` (a translation key) or `{}` (nothing to do). `changeItems` resolves to the conflict key, if any.

A function can't be sent to a server, but it can stay on the client side with optimistic concurrency:

1. `GET` the list with its version (`ETag`)
2. Apply `change` to the items
3. If there is something to store, send it with `If-Match: <version>`
4. If the server answers `412` (someone wrote meanwhile), go back to step 1

`change` has no side effect, so it can safely be run several times.

## Pitfalls

- **Service worker:** `web/public/sw.js` caches every same-origin `GET` and ignores the other origins. An API on another origin (different scheme, host or port) is therefore never cached. If it is served from the application origin, through a reverse proxy for instance, exclude its path (`/api/…`), or the application will show stale data.
- **Cross-origin API:** the server must allow the application origin (CORS), including the `If-Match` request header and exposing `ETag`. With a session cookie, use `credentials: 'include'` for `fetch` and `withCredentials: true` for `EventSource`; if the API is on another site (not just another subdomain or port), the cookie must be `SameSite=None; Secure`, and browsers blocking third-party cookies will reject it.
- **Docker stack:** the API is called by the browser, not by the web container: its URL must be reachable from the user's device (not a Compose service name), and be part of the runtime configuration.
- **First snapshot:** the items are only displayed by the `onSnapshot` callback, which must therefore be called right after subscribing. Send the full state again after a reconnection.
- **`register`:** a user given synchronously arrives before the screens listen to it, and nothing is displayed.
- **Permissions:** what the Firestore rules check today (see `README.md`) must be enforced by the server.
- **Choice of the implementation:** `web/index.html` loads `db.js` directly. Replace the file or make the choice configurable.
- **Configuration:** `db.js` loads `config/firebaseConfig.js`, which the service worker never caches and Docker mounts at runtime. A replacement configuration needs the same treatment.

## SSE or WebSockets?

SSE is enough, since writes go through REST and only the server needs to push data. It reconnects by itself. `EventSource` can't send an `Authorization` header, so a session cookie is the simplest way to authenticate.
