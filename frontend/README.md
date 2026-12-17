# QwickCall frontend

The public website, the account screens and the three dashboards, in one React app. The backend serves the built files.

React 19, TypeScript, Vite 8, Tailwind 3, Lucide icons. There is no router or state library: routing is [`router.ts`](src/components/landing/router.ts), shared state is [`AppContext.tsx`](src/context/AppContext.tsx).

## Commands
```bash
npm ci            # install
npm run dev       # live reload on http://localhost:3000 (API calls go to the backend on :8001)
npm run build     # type-check, then build into ../backend/static
npm run lint
```
`BUILD_OUT_DIR=/some/folder npm run build` builds somewhere else. The built files are not committed; Docker builds them itself.

## Pages
| URL | Page |
|---|---|
| `/` | Landing page. Its sections are `/#counselors`, `/#how-it-works`, `/#product`, `/#try`, `/#pricing`, `/#faq` (old links such as `/pricing` forward to them) |
| `/signup` | Create an account: details, then the 6-digit code sent by email |
| `/login` | Sign in (clients, partners and admins) |
| `/forgot-password` | Email, then a 6-digit code, then a new password |
| `/set-password?token=…` | Choose a password, from the welcome email or after a forgot-password code |
| `/app`, `/app/<screen>` | Client workspace: `analytics`, `agents`, `knowledge`, `test-lab`, `calls`, `leads`, `workflows`, `integrations`, `numbers`, `whatsapp`, `simulator`, `credits` |
| `/partner`, `/partner/clients` | Partner (reseller) console |
| `/admin`, `/admin/resellers`, `/admin/clients`, `/admin/numbers`, `/admin/features` | Platform admin console |

## Folders
| Folder | What is in it |
|---|---|
| `src/components/landing` | Landing page and the router |
| `src/components/auth` | Sign-up, sign-in, forgot password, set password, and the shared code step |
| `src/components/tenant` | Client workspace screens |
| `src/components/admin`, `src/components/reseller` | Admin and partner consoles |
| `src/components/layout` | Sidebar, top bar, command palette |
| `src/components/simulator` | Text simulator |
| `src/services/api.ts` | Every call to the backend |

## Settings (optional, at build time)
| Variable | What it does |
|---|---|
| `VITE_API_URL` | Backend address, when it is not the same site |
| `VITE_DEMO_TENANT_ID` | Client whose agent the public demo chat uses. Without it, the backend's `DEFAULT_TENANT_ID` |

## Design
Follow [`DESIGN.md`](DESIGN.md) (Apple-style base) and [`DESIGN.elevenlabs.md`](DESIGN.elevenlabs.md) (voice accents). No animations inside the dashboards.
