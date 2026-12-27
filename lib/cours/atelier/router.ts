/** React Router, réduit aux pièces du parcours. L'adresse vit en mémoire. */
import { Fragment, createContext, createElement as h, isValidElement, Children, useContext, useEffect, useState, type ReactNode, type MouseEvent } from "react";

type Place = { pathname: string; search: string };
type Nav = { place: Place; go: (to: string | number, options?: { replace?: boolean }) => void };
type Found = { params: Record<string, string>; outlet: ReactNode; base: string };
const NavContext = createContext<Nav | null>(null);
const RouteContext = createContext<Found>({ params: {}, outlet: null, base: "" });

const placeOf = (to: string): Place => {
  const [pathname, search] = to.split("?");
  return { pathname: pathname || "/", search: search ? `?${search}` : "" };
};
export function MemoryRouter({ children, initialEntries = ["/"] }: { children?: ReactNode; initialEntries?: string[] }) {
  const [state, setState] = useState({ list: initialEntries.map(placeOf), at: initialEntries.length - 1 });
  const go: Nav["go"] = (to, options) =>
    setState((now) => {
      if (typeof to === "number") return { ...now, at: Math.max(0, Math.min(now.list.length - 1, now.at + to)) };
      const kept = now.list.slice(0, now.at + (options?.replace ? 0 : 1));
      return { list: [...kept, placeOf(to)], at: kept.length };
    });
  return h(NavContext.Provider, { value: { place: state.list[state.at], go } }, children);
}
/** Dans l'atelier il n'y a pas de barre d'adresse : BrowserRouter garde la sienne. */
export function BrowserRouter({ children }: { children?: ReactNode }) {
  const start = (globalThis as { __depart?: string }).__depart ?? "/";
  return h(MemoryRouter, { initialEntries: [start] }, children);
}
function useNav(): Nav {
  const nav = useContext(NavContext);
  if (!nav) throw new Error("useRoutes() may be used only in the context of a <Router> component.");
  return nav;
}
export const useLocation = () => useNav().place;
export const useNavigate = () => useNav().go;
export const useParams = () => useContext(RouteContext).params;
export function useSearchParams(): [URLSearchParams, (next: Record<string, string> | URLSearchParams) => void] {
  const { place, go } = useNav();
  return [new URLSearchParams(place.search), (next) => go(`${place.pathname}?${new URLSearchParams(next)}`)];
}

type Node = { path?: string; index?: boolean; element?: ReactNode; children: Node[] };
export function Route(props: { path?: string; index?: boolean; element?: ReactNode; children?: ReactNode }): ReactNode {
  void props;
  throw new Error("A <Route> is only ever to be used as the child of <Routes> element.");
}
function read(children: ReactNode): Node[] {
  return Children.toArray(children).flatMap((one) => {
    if (!isValidElement(one)) return [];
    const props = one.props as { path?: string; index?: boolean; element?: ReactNode; children?: ReactNode };
    if (one.type === Fragment) return read(props.children);
    return [{ path: props.path, index: props.index, element: props.element, children: read(props.children) }];
  });
}
const cut = (path = "") => path.split("/").filter(Boolean);
function seek(nodes: Node[], have: string[]): { node: Node; params: Record<string, string>; rest: string[] }[] | null {
  const score = (node: Node) => (node.path === "*" ? -1 : cut(node.path).reduce((sum, one) => sum + (one.startsWith(":") ? 1 : 3), node.index ? 2 : 0));
  for (const node of [...nodes].sort((a, b) => score(b) - score(a))) {
    if (node.path === "*") return [{ node, params: {}, rest: [] }];
    const want = cut(node.path);
    if (want.length > have.length) continue;
    const params: Record<string, string> = {};
    if (!want.every((one, i) => (one.startsWith(":") ? Boolean((params[one.slice(1)] = decodeURIComponent(have[i]))) : one === have[i]))) continue;
    const rest = have.slice(want.length);
    if (node.children.length) {
      const inside = seek(node.children, rest);
      if (inside) return [{ node, params, rest }, ...inside];
    }
    if (!rest.length) return [{ node, params, rest }];
  }
  return null;
}
export function Routes({ children }: { children?: ReactNode }) {
  const { place } = useNav();
  const line = seek(read(children), cut(place.pathname));
  if (!line) return null;
  const params = Object.assign({}, ...line.map((one) => one.params)) as Record<string, string>;
  return line.reduceRight<ReactNode>((outlet, { node }) => h(RouteContext.Provider, { value: { params, outlet, base: "" } }, node.element ?? outlet), null);
}
export const Outlet = () => useContext(RouteContext).outlet;
type LinkProps = { to: string; replace?: boolean; children?: ReactNode; onClick?: (event: MouseEvent) => void; className?: unknown; [more: string]: unknown };
export function Link({ to, replace, onClick, ...rest }: LinkProps) {
  const { go } = useNav();
  return h("a", {
    ...(rest as object),
    href: to,
    onClick: (event: MouseEvent) => {
      onClick?.(event);
      if (event.defaultPrevented) return;
      event.preventDefault();
      go(to, { replace });
    },
  });
}
export function NavLink({ className, end, ...rest }: LinkProps & { end?: boolean }) {
  const { place } = useNav();
  const isActive = place.pathname === rest.to || (!end && rest.to !== "/" && place.pathname.startsWith(`${rest.to}/`));
  const name = typeof className === "function" ? (className as (state: { isActive: boolean }) => string)({ isActive }) : [className, isActive ? "active" : ""].filter(Boolean).join(" ");
  return h(Link, { ...rest, className: name || undefined, "aria-current": isActive ? "page" : undefined } as LinkProps);
}
export function Navigate({ to, replace }: { to: string; replace?: boolean }) {
  const { go } = useNav();
  useEffect(() => {
    go(to, { replace });
    // Une redirection ne part qu'une fois par destination.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [to]);
  return null;
}
