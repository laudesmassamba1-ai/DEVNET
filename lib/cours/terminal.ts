/**
 * Un terminal d'apprentissage : fichiers, Git, Node et npm, en mémoire.
 *
 * Rien ne touche l'ordinateur du membre ni DevNet. Les commandes gardent la
 * syntaxe et les messages des vraies, pour que l'habitude se transporte.
 */
export type Files = Record<string, string>;
type Commit = { id: string; message: string; tree: Files; parents: string[]; at: number };
export type Git = {
  commits: Record<string, Commit>;
  branches: Record<string, string | null>;
  head: string;
  index: Files;
  remotes: Record<string, string>;
  /** Ce que chaque dépôt distant a reçu : `origin/main` → commit. */
  pushed: Record<string, string>;
  tags: Record<string, string>;
  merging: string | null;
};
export type Shell = { cwd: string; files: Files; dirs: string[]; git: Git | null; env: Record<string, string>; history: string[] };
export type Runner = (files: Files, entry: string, env: Record<string, string>) => Promise<{ lines: string[]; failed: boolean }>;
export type Reply = { shell: Shell; out: string; bad?: boolean; clear?: boolean; edit?: string };

const HOME = "/projet";
export const freshShell = (files: Files = {}): Shell => ({
  cwd: HOME,
  files: Object.fromEntries(Object.entries(files).map(([name, text]) => [`${HOME}/${name}`, text])),
  dirs: [HOME, ...new Set(Object.keys(files).flatMap((name) => name.split("/").slice(0, -1).map((_, i, all) => `${HOME}/${all.slice(0, i + 1).join("/")}`)))],
  git: null,
  env: {},
  history: [],
});

class Stop extends Error {}
const no = (text: string): never => {
  throw new Stop(text);
};
const norm = (cwd: string, path: string) => {
  const out: string[] = [];
  const whole = path === "~" || path.startsWith("~/") ? HOME + path.slice(1) : path.startsWith("/") ? path : `${cwd}/${path}`;
  for (const part of whole.split("/")) {
    if (part === "..") out.pop();
    else if (part && part !== ".") out.push(part);
  }
  return `/${out.join("/")}`;
};
const parent = (path: string) => path.slice(0, path.lastIndexOf("/")) || "/";
const base = (path: string) => path.slice(path.lastIndexOf("/") + 1);
/** Les fichiers du projet suivis par Git, nommés depuis sa racine. */
const work = (shell: Shell): Files => {
  const ignore = (shell.files[`${HOME}/.gitignore`] ?? "").split("\n").map((one) => one.trim().replace(/^\/|\/$/g, "")).filter((one) => one && !one.startsWith("#"));
  return Object.fromEntries(
    Object.entries(shell.files)
      .filter(([path]) => path.startsWith(`${HOME}/`))
      .map(([path, text]) => [path.slice(HOME.length + 1), text] as const)
      .filter(([name]) => !ignore.some((rule) => name === rule || name.startsWith(`${rule}/`) || name.includes(`/${rule}/`) || (rule.startsWith("*") && name.endsWith(rule.slice(1))))),
  );
};
const headOf = (git: Git): Commit | null => git.commits[(git.head in git.branches ? git.branches[git.head] : git.head) ?? ""] ?? null;
const lineage = (git: Git, id: string | null | undefined): Commit[] => {
  const seen = new Map<string, Commit>();
  const wait = id ? [id] : [];
  while (wait.length) {
    const one = git.commits[wait.pop()!];
    if (!one || seen.has(one.id)) continue;
    seen.set(one.id, one);
    wait.push(...one.parents);
  }
  return [...seen.values()].sort((a, b) => b.at - a.at);
};
const gap = (from: Files, to: Files) => ({
  added: Object.keys(to).filter((one) => !(one in from)),
  changed: Object.keys(to).filter((one) => one in from && from[one] !== to[one]),
  gone: Object.keys(from).filter((one) => !(one in to)),
});
const hash = (text: string) => {
  let [a, b] = [0x811c9dc5, 0x1234567];
  for (const letter of text) {
    a = Math.imul(a ^ letter.charCodeAt(0), 0x01000193);
    b = Math.imul(b + letter.charCodeAt(0), 0x5bd1e995) ^ (b >>> 13);
  }
  return ((a >>> 0).toString(16).padStart(8, "0") + (b >>> 0).toString(16).padStart(8, "0")).slice(0, 12);
};
function commit(git: Git, message: string, parents: string[]): Commit {
  const at = Object.keys(git.commits).length + 1;
  const one: Commit = { id: hash(`${at}|${message}|${JSON.stringify(git.index)}`), message, tree: { ...git.index }, parents, at };
  git.commits[one.id] = one;
  if (git.head in git.branches) git.branches[git.head] = one.id;
  else git.head = one.id;
  return one;
}
/** Remplace les fichiers suivis par ceux d'un commit. */
function checkout(shell: Shell, tree: Files) {
  const git = shell.git!;
  for (const name of Object.keys(git.index)) if (!(name in tree)) delete shell.files[`${HOME}/${name}`];
  for (const [name, text] of Object.entries(tree)) shell.files[`${HOME}/${name}`] = text;
  git.index = { ...tree };
}
const dirty = (shell: Shell) => {
  const now = work(shell);
  return Object.entries(shell.git!.index).some(([name, text]) => now[name] !== text) || JSON.stringify(shell.git!.index) !== JSON.stringify(headOf(shell.git!)?.tree ?? {});
};

function git(shell: Shell, args: string[]): string {
  const [action, ...rest] = args;
  if (!action) return "usage: git <commande> : init, status, add, commit, log, diff, branch, switch, merge, restore, remote, push, tag";
  if (action === "init") {
    if (shell.cwd !== HOME) no("Place-toi à la racine du projet (cd ~) avant git init.");
    if (shell.git) return "Reinitialized existing Git repository in /projet/.git/";
    shell.git = { commits: {}, branches: { main: null }, head: "main", index: {}, remotes: {}, pushed: {}, tags: {}, merging: null };
    return "Initialized empty Git repository in /projet/.git/";
  }
  if (action === "config") return "";
  if (action === "--version") return "git version 2.47.0";
  const repo = shell.git ?? no("fatal: not a git repository (or any of the parent directories): .git");
  const now = work(shell);
  const top = headOf(repo);
  const words = rest.filter((one) => !one.startsWith("-"));
  const flag = (...names: string[]) => rest.some((one) => names.includes(one));

  switch (action) {
    case "status": {
      const staged = gap(top?.tree ?? {}, repo.index);
      const tracked = Object.fromEntries(Object.entries(now).filter(([name]) => name in repo.index));
      const loose = gap(repo.index, tracked);
      const fresh = Object.keys(now).filter((one) => !(one in repo.index));
      const list = (title: string, rows: string[]) => (rows.length ? `\n${title}\n${rows.map((one) => `        ${one}`).join("\n")}` : "");
      const out = [
        repo.head in repo.branches ? `On branch ${repo.head}` : `HEAD detached at ${repo.head.slice(0, 7)}`,
        top ? "" : "\nNo commits yet",
        repo.merging ? "\nYou have unmerged paths.\n  (fix conflicts and run \"git commit\")" : "",
        list("Changes to be committed:", [...staged.added.map((one) => `new file:   ${one}`), ...staged.changed.map((one) => `modified:   ${one}`), ...staged.gone.map((one) => `deleted:    ${one}`)]),
        list("Changes not staged for commit:", [...loose.changed.map((one) => `modified:   ${one}`), ...loose.gone.map((one) => `deleted:    ${one}`)]),
        list("Untracked files:", fresh),
      ].filter(Boolean);
      if (out.length === 1) out.push("nothing to commit, working tree clean");
      return out.join("\n");
    }
    case "add": {
      if (!rest.length) no("Nothing specified, nothing added.");
      for (const path of rest) {
        if ([".", "-A", "--all"].includes(path)) repo.index = { ...now };
        else {
          const name = norm(shell.cwd, path).slice(HOME.length + 1);
          const found = Object.keys(now).filter((one) => one === name || one.startsWith(`${name}/`));
          if (!found.length && !(name in repo.index)) no(`fatal: pathspec '${path}' did not match any files`);
          if (!found.length) delete repo.index[name];
          for (const one of found) repo.index[one] = now[one];
        }
      }
      return "";
    }
    case "commit": {
      const at = rest.findIndex((one) => /^-a?m$/.test(one));
      const message = at >= 0 ? rest[at + 1] : undefined;
      if (rest.includes("-am") || flag("-a")) for (const name of Object.keys(repo.index)) { if (name in now) repo.index[name] = now[name]; else delete repo.index[name]; }
      if (!message && !repo.merging) no("Donne un message : git commit -m \"Ce que tu as fait\"");
      if (Object.values(repo.index).some((text) => text.includes("<<<<<<<"))) no("error: Committing is not possible because you have unmerged files.");
      if (!repo.merging && JSON.stringify(repo.index) === JSON.stringify(top?.tree ?? {})) no(`On branch ${repo.head}\nnothing to commit, working tree clean`);
      const change = gap(top?.tree ?? {}, repo.index);
      const one = commit(repo, message ?? `Merge branch '${repo.merging}'`, [top?.id, repo.merging ? repo.branches[repo.merging] : null].filter((each): each is string => Boolean(each)));
      repo.merging = null;
      const count = change.added.length + change.changed.length + change.gone.length;
      return `[${repo.head}${top ? "" : " (root-commit)"} ${one.id.slice(0, 7)}] ${one.message}\n ${count} file${count > 1 ? "s" : ""} changed`;
    }
    case "log": {
      if (!top) no(`fatal: your current branch '${repo.head}' does not have any commits yet`);
      const all = lineage(repo, top!.id);
      const names = (id: string) => {
        const list = [...Object.entries(repo.branches).filter(([, one]) => one === id).map(([name]) => (name === repo.head ? `HEAD -> ${name}` : name)), ...Object.entries(repo.pushed).filter(([, one]) => one === id).map(([name]) => name), ...Object.entries(repo.tags).filter(([, one]) => one === id).map(([name]) => `tag: ${name}`)];
        return list.length ? ` (${list.join(", ")})` : "";
      };
      return all.map((one) => (flag("--oneline") ? `${one.id.slice(0, 7)}${names(one.id)} ${one.message}` : `commit ${one.id}${names(one.id)}\n\n    ${one.message}\n`)).join("\n");
    }
    case "diff": {
      const [from, to] = flag("--staged", "--cached") ? [top?.tree ?? {}, repo.index] : [repo.index, now];
      return Object.keys(from).filter((name) => from[name] !== to[name]).map((name) => {
        const [a, b] = [from[name].split("\n"), (to[name] ?? "").split("\n")];
        return [`diff --git a/${name} b/${name}`, ...a.filter((one) => !b.includes(one)).map((one) => `-${one}`), ...b.filter((one) => !a.includes(one)).map((one) => `+${one}`)].join("\n");
      }).join("\n");
    }
    case "branch": {
      if (flag("-d", "-D")) {
        const name = words[0];
        if (!(name in repo.branches)) no(`error: branch '${name}' not found`);
        if (name === repo.head) no(`error: cannot delete branch '${name}' used by worktree at '/projet'`);
        if (!flag("-D") && !lineage(repo, top?.id).some((one) => one.id === repo.branches[name])) no(`error: the branch '${name}' is not fully merged`);
        delete repo.branches[name];
        return `Deleted branch ${name}.`;
      }
      if (flag("-M", "-m")) {
        const name = words.at(-1) ?? no("Donne le nouveau nom : git branch -M main");
        const kept = repo.branches[repo.head];
        delete repo.branches[repo.head];
        repo.branches[name] = kept;
        repo.head = name;
        return "";
      }
      if (!words.length) return Object.keys(repo.branches).sort().map((one) => `${one === repo.head ? "*" : " "} ${one}`).join("\n");
      if (words[0] in repo.branches) no(`fatal: a branch named '${words[0]}' already exists`);
      if (!top) no("fatal: not a valid object name: 'main' (fais d'abord un commit)");
      repo.branches[words[0]] = top!.id;
      return "";
    }
    case "switch":
    case "checkout": {
      const name = words[0] ?? no("Donne le nom d'une branche.");
      if (flag("-c", "-b")) {
        if (name in repo.branches) no(`fatal: a branch named '${name}' already exists`);
        repo.branches[name] = top?.id ?? null;
        repo.head = name;
        return `Switched to a new branch '${name}'`;
      }
      const target = name in repo.branches ? repo.branches[name] : Object.keys(repo.commits).find((one) => one.startsWith(name) && name.length >= 4);
      if (target === undefined) no(`fatal: invalid reference: ${name}`);
      if (name === repo.head) return `Already on '${name}'`;
      if (dirty(shell)) no("error: Your local changes would be overwritten by checkout.\nPlease commit your changes before you switch branches.");
      checkout(shell, repo.commits[target ?? ""]?.tree ?? {});
      repo.head = name in repo.branches ? name : target!;
      return name in repo.branches ? `Switched to branch '${name}'` : `HEAD is now at ${target!.slice(0, 7)}`;
    }
    case "merge": {
      if (flag("--abort")) {
        if (!repo.merging) no("fatal: There is no merge to abort (MERGE_HEAD missing).");
        repo.merging = null;
        checkout(shell, top!.tree);
        return "";
      }
      const name = words[0];
      if (!(name in repo.branches)) no(`merge: ${name} - not something we can merge`);
      if (dirty(shell)) no("error: Your local changes would be overwritten by merge. Commit them first.");
      const other = repo.commits[repo.branches[name] ?? ""];
      const mine = lineage(repo, top?.id);
      if (!other || mine.some((one) => one.id === other.id)) return "Already up to date.";
      const theirs = lineage(repo, other.id);
      if (!top || theirs.some((one) => one.id === top.id)) {
        checkout(shell, other.tree);
        repo.branches[repo.head] = other.id;
        return `Updating ${top?.id.slice(0, 7)}..${other.id.slice(0, 7)}\nFast-forward`;
      }
      const root = mine.find((one) => theirs.some((two) => two.id === one.id))?.tree ?? {};
      const tree: Files = {};
      const fights: string[] = [];
      for (const file of new Set([...Object.keys(top.tree), ...Object.keys(other.tree)])) {
        const [was, ours, them] = [root[file], top.tree[file], other.tree[file]];
        if (ours === them || them === was) { if (ours !== undefined) tree[file] = ours; }
        else if (ours === was) { if (them !== undefined) tree[file] = them; }
        else {
          fights.push(file);
          tree[file] = `<<<<<<< HEAD\n${ours ?? ""}\n=======\n${them ?? ""}\n>>>>>>> ${name}\n`;
        }
      }
      checkout(shell, tree);
      if (fights.length) {
        repo.merging = name;
        for (const file of fights) repo.index[file] = top.tree[file] ?? "";
        no(`${fights.map((file) => `CONFLICT (content): Merge conflict in ${file}`).join("\n")}\nAutomatic merge failed; fix conflicts and then commit the result.`);
      }
      commit(repo, `Merge branch '${name}'`, [top.id, other.id]);
      return "Merge made by the 'ort' strategy.";
    }
    case "restore": {
      for (const path of words) {
        const name = norm(shell.cwd, path).slice(HOME.length + 1);
        if (flag("--staged")) { if (top && name in top.tree) repo.index[name] = top.tree[name]; else delete repo.index[name]; }
        else if (name in repo.index) shell.files[`${HOME}/${name}`] = repo.index[name];
        else no(`error: pathspec '${path}' did not match any file(s) known to git`);
      }
      return "";
    }
    case "remote":
      if (rest[0] === "add") {
        if (!rest[2]) no("usage: git remote add <nom> <adresse>");
        if (rest[1] in repo.remotes) no(`error: remote ${rest[1]} already exists.`);
        repo.remotes[rest[1]] = rest[2];
        return "";
      }
      return Object.entries(repo.remotes).map(([name, url]) => (flag("-v") ? `${name}\t${url} (fetch)\n${name}\t${url} (push)` : name)).join("\n");
    case "push": {
      const [remote = "origin", name = repo.head] = words;
      if (!(remote in repo.remotes)) no(`fatal: '${remote}' does not appear to be a git repository`);
      const id = repo.branches[name] ?? repo.tags[name] ?? no(`error: src refspec ${name} does not match any`);
      if (repo.pushed[`${remote}/${name}`] === id) return "Everything up-to-date";
      repo.pushed[`${remote}/${name}`] = id;
      return `To ${repo.remotes[remote]}\n * ${name} -> ${name}${flag("-u", "--set-upstream") ? `\nbranch '${name}' set up to track '${remote}/${name}'.` : ""}`;
    }
    case "tag":
      if (!words.length) return Object.keys(repo.tags).join("\n");
      if (!top) no("fatal: Failed to resolve 'HEAD' as a valid ref.");
      repo.tags[words[0]] = top!.id;
      return "";
    default:
      return no(`git: '${action}' is not a git command. See 'git --help'.`);
  }
}

async function npm(shell: Shell, args: string[], runner: Runner | null): Promise<string> {
  const path = `${HOME}/package.json`;
  const [action, ...rest] = args;
  if (action === "-v" || action === "--version") return "11.4.0";
  if (action === "init") {
    shell.files[path] = JSON.stringify({ name: "projet", version: "1.0.0", main: "index.js", scripts: { test: 'echo "Error: no test specified" && exit 1' } }, null, 2);
    return `Wrote to ${path}`;
  }
  const raw = shell.files[path] ?? no("npm error enoent Could not read package.json. Commence par : npm init -y");
  let pkg: { scripts?: Record<string, string>; [more: string]: unknown } = {};
  try { pkg = JSON.parse(raw); } catch { no("npm error JSON.parse package.json : le fichier n'est pas du JSON valide."); }
  if (["install", "i", "add"].includes(action)) {
    const names = rest.filter((one) => !one.startsWith("-"));
    const key = rest.some((one) => ["-D", "--save-dev"].includes(one)) ? "devDependencies" : "dependencies";
    if (names.length) pkg[key] = { ...(pkg[key] as object), ...Object.fromEntries(names.map((one) => [one.replace(/(?<=.)@.*$/, ""), one.match(/(?<=.)@(.+)$/)?.[1] ?? "latest"])) };
    shell.files[path] = JSON.stringify(pkg, null, 2);
    const all = Object.keys({ ...(pkg.dependencies as object), ...(pkg.devDependencies as object) });
    if (!shell.dirs.includes(`${HOME}/node_modules`)) shell.dirs.push(`${HOME}/node_modules`);
    for (const one of all) shell.files[`${HOME}/node_modules/${one}/package.json`] = JSON.stringify({ name: one });
    shell.files[`${HOME}/package-lock.json`] = JSON.stringify({ lockfileVersion: 3, packages: all }, null, 2);
    return `added ${all.length} package${all.length > 1 ? "s" : ""}\n\nfound 0 vulnerabilities`;
  }
  const name = action === "run" ? rest[0] : ["start", "test"].includes(action) ? action : no(`Unknown command: "${action}"`);
  if (!name) return Object.entries(pkg.scripts ?? {}).map(([one, line]) => `  ${one}\n    ${line}`).join("\n");
  const line = pkg.scripts?.[name] ?? no(`npm error Missing script: "${name}"`);
  const done = await type(shell, line, runner, false);
  Object.assign(shell, done.shell);
  if (done.bad) no(`> ${line}\n\n${done.out}`);
  return `> ${line}\n\n${done.out}`;
}

/** Coupe une ligne en mots, guillemets et variables compris. */
function words(line: string, env: Record<string, string>): string[] {
  const out: string[] = [];
  for (const match of line.matchAll(/(?:[^\s"'>]+|"[^"]*"|'[^']*')+|>>?/g)) {
    out.push(match[0].replace(/"([^"]*)"|'([^']*)'|([^"']+)/g, (_, double?: string, single?: string, bare?: string) => single ?? (double ?? bare ?? "").replace(/\$\{?(\w+)\}?/g, (_all, name: string) => env[name] ?? "")));
  }
  return out;
}

async function one(shell: Shell, line: string, runner: Runner | null): Promise<{ out: string; clear?: boolean; edit?: string }> {
  let args = words(line, shell.env);
  let to: { path: string; more: boolean } | null = null;
  const at = args.findIndex((each) => each === ">" || each === ">>");
  if (at >= 0) {
    to = { path: norm(shell.cwd, args[at + 1] ?? no("bash: syntax error near unexpected token `newline'")), more: args[at] === ">>" };
    args = args.slice(0, at);
  }
  const local = { ...shell.env };
  while (/^\w+=/.test(args[0] ?? "")) {
    const [name, ...value] = args.shift()!.split("=");
    if (args.length) local[name] = value.join("=");
    else shell.env[name] = value.join("=");
  }
  const [name, ...rest] = args;
  const flags = rest.filter((each) => /^-\w/.test(each)).join("");
  const paths = rest.filter((each) => !/^-\w/.test(each));
  const isDir = (path: string) => shell.dirs.includes(path);
  const need = (path: string) => shell.files[norm(shell.cwd, path)] ?? no(`${name}: ${path}: ${isDir(norm(shell.cwd, path)) ? "Is a directory" : "No such file or directory"}`);
  const under = (path: string) => [...new Set([...shell.dirs, ...Object.keys(shell.files), ...(shell.git ? [`${HOME}/.git`] : [])].filter((each) => parent(each) === path && each !== path).map(base))].sort();
  const write = (path: string, text: string) => {
    if (!isDir(parent(path))) no(`bash: ${path}: No such file or directory`);
    shell.files[path] = text;
  };
  let out = "";
  switch (name) {
    case undefined: break;
    case "help": out = "Fichiers : ls, cd, pwd, mkdir, touch, cat, echo, cp, mv, rm, tree, code <fichier>\nOutils : git, node, npm, export, history, clear"; break;
    case "pwd": out = shell.cwd; break;
    case "whoami": out = "membre"; break;
    case "clear": return { out: "", clear: true };
    case "history": out = shell.history.map((each, i) => `${String(i + 1).padStart(4)}  ${each}`).join("\n"); break;
    case "echo": out = rest.join(" "); break;
    case "export": for (const each of rest) { const [key, ...value] = each.split("="); shell.env[key] = value.join("="); } break;
    case "ls": {
      const path = norm(shell.cwd, paths[0] ?? ".");
      if (path in shell.files) out = paths[0];
      else if (!isDir(path)) no(`ls: cannot access '${paths[0]}': No such file or directory`);
      else out = under(path).filter((each) => flags.includes("a") || !each.startsWith(".")).map((each) => (isDir(`${path}/${each}`) || each === ".git" ? `${each}/` : each)).join(flags.includes("l") ? "\n" : "  ");
      break;
    }
    case "tree": {
      const draw = (path: string, pad: string): string[] => under(path).filter((each) => !each.startsWith(".") && each !== "node_modules").flatMap((each, i, all) => [`${pad}${i === all.length - 1 ? "└── " : "├── "}${each}`, ...(isDir(`${path}/${each}`) ? draw(`${path}/${each}`, `${pad}${i === all.length - 1 ? "    " : "│   "}`) : [])]);
      out = [".", ...draw(shell.cwd, "")].join("\n");
      break;
    }
    case "cd": {
      const path = norm(shell.cwd, paths[0] ?? "~");
      if (!isDir(path)) no(`bash: cd: ${paths[0]}: ${path in shell.files ? "Not a directory" : "No such file or directory"}`);
      shell.cwd = path;
      break;
    }
    case "mkdir":
      if (!paths.length) no("mkdir: missing operand");
      for (const each of paths) {
        const path = norm(shell.cwd, each);
        if (isDir(path)) { if (!flags.includes("p")) no(`mkdir: cannot create directory '${each}': File exists`); continue; }
        if (!isDir(parent(path)) && !flags.includes("p")) no(`mkdir: cannot create directory '${each}': No such file or directory`);
        path.split("/").slice(1).reduce((up, part) => { const next = `${up}/${part}`; if (!isDir(next)) shell.dirs.push(next); return next; }, "");
      }
      break;
    case "touch": for (const each of paths) { const path = norm(shell.cwd, each); write(path, shell.files[path] ?? ""); } break;
    case "cat": out = paths.map(need).join("\n"); break;
    case "code": case "nano": case "vim": case "vi": {
      const path = norm(shell.cwd, paths[0] ?? no("Donne un fichier : code index.js"));
      if (isDir(path)) no(`${paths[0]} est un dossier.`);
      write(path, shell.files[path] ?? "");
      return { out: "", edit: path };
    }
    case "rm":
      for (const each of paths) {
        const path = norm(shell.cwd, each);
        if (path === HOME || !path.startsWith(HOME)) no("rm: le dossier du projet se garde.");
        if (each === ".git" && flags.includes("r")) { shell.git = null; continue; }
        if (isDir(path)) {
          if (!flags.includes("r")) no(`rm: cannot remove '${each}': Is a directory`);
          shell.dirs = shell.dirs.filter((one) => one !== path && !one.startsWith(`${path}/`));
          for (const file of Object.keys(shell.files)) if (file.startsWith(`${path}/`)) delete shell.files[file];
        } else if (path in shell.files) delete shell.files[path];
        else if (!flags.includes("f")) no(`rm: cannot remove '${each}': No such file or directory`);
      }
      break;
    case "cp": case "mv": {
      const text = need(paths[0]);
      let path = norm(shell.cwd, paths[1] ?? no(`${name}: missing destination file operand`));
      if (isDir(path)) path = `${path}/${base(paths[0])}`;
      write(path, text);
      if (name === "mv") delete shell.files[norm(shell.cwd, paths[0])];
      break;
    }
    case "git": out = git(shell, rest); break;
    case "npm": out = await npm(shell, rest, runner); break;
    case "node": {
      if (rest[0] === "-v" || rest[0] === "--version") { out = "v24.4.0"; break; }
      const path = norm(shell.cwd, paths[0] ?? no("Donne un fichier : node index.js"));
      if (!(path in shell.files)) no(`Error: Cannot find module '${path}'`);
      if (!runner) no("node: indisponible ici");
      const ran = await runner!(shell.files, path, local);
      out = ran.lines.join("\n");
      if (ran.failed) no(out);
      break;
    }
    default: no(`bash: ${name}: command not found`);
  }
  if (to) {
    write(to.path, `${to.more ? (shell.files[to.path] ?? "") : ""}${out}\n`);
    out = "";
  }
  return { out };
}

/** Joue une ligne et rend un nouvel état ; l'ancien ne bouge pas. */
export async function type(before: Shell, line: string, runner: Runner | null, keep = true): Promise<Reply> {
  const shell = structuredClone(before);
  if (keep && line.trim()) shell.history.push(line.trim());
  const outs: string[] = [];
  let edit: string | undefined;
  for (const part of line.split(/&&|;(?=(?:[^"']*["'][^"']*["'])*[^"']*$)/)) {
    try {
      const said = await one(shell, part.trim(), runner);
      if (said.clear) { outs.length = 0; return { shell, out: "", clear: true }; }
      if (said.out) outs.push(said.out);
      edit = said.edit ?? edit;
    } catch (problem) {
      if (!(problem instanceof Stop)) throw problem;
      return { shell, out: [...outs, problem.message].join("\n"), bad: true };
    }
  }
  return { shell, out: outs.join("\n"), edit };
}

/**
 * Les vérifications d'un exercice : une par ligne, `phrase :: règle arguments`.
 * Aucune n'exécute de code.
 */
export function inspect(shell: Shell, rules: string): { nom: string; ok: boolean }[] {
  const repo = shell.git;
  const tree = (name?: string) => (repo ? repo.commits[repo.branches[name ?? repo.head] ?? ""]?.tree : undefined);
  const count = (name: string) => (repo ? lineage(repo, repo.branches[name]).length : 0);
  return rules.split("\n").filter((one) => one.includes("::")).map((row) => {
    const [nom, rule] = row.split("::").map((one) => one.trim());
    const [kind, a = "", ...more] = rule.split(" ");
    const b = more.join(" ");
    const file = shell.files[`${HOME}/${a}`];
    const ok = {
      fichier: () => file !== undefined,
      absent: () => file === undefined && !shell.dirs.includes(`${HOME}/${a}`),
      dossier: () => shell.dirs.includes(`${HOME}/${a}`),
      contient: () => file !== undefined && new RegExp(b, "is").test(file),
      sans: () => file !== undefined && !new RegExp(b, "is").test(file),
      depot: () => repo !== null,
      commits: () => count(a) >= Number(b),
      branche: () => Boolean(repo && a in repo.branches),
      pasbranche: () => Boolean(repo && !(a in repo.branches)),
      sur: () => repo?.head === a,
      suivi: () => tree()?.[a] !== undefined,
      passuivi: () => Boolean(repo && tree() && tree()![a] === undefined && repo.index[a] === undefined),
      fusionne: () => Boolean(repo && a in repo.branches && lineage(repo, repo.branches[repo.head]).some((one) => one.id === repo.branches[a])),
      fusion: () => Boolean(repo && Object.values(repo.commits).some((one) => one.parents.length > 1)),
      propre: () => Boolean(repo && headOf(repo) && !dirty(shell)),
      distant: () => Boolean(repo && a in repo.remotes),
      pousse: () => Boolean(repo && repo.pushed[a] && repo.pushed[a] === (repo.branches[a.split("/")[1]] ?? repo.tags[a.split("/")[1]])),
      etiquette: () => Boolean(repo && a in repo.tags),
      message: () => Boolean(repo && Object.values(repo.commits).some((one) => new RegExp([a, ...more].join(" "), "i").test(one.message))),
      commande: () => shell.history.some((one) => new RegExp([a, ...more].join(" ")).test(one)),
      env: () => shell.env[a] !== undefined && new RegExp(b).test(shell.env[a]),
    }[kind];
    if (!ok) throw new Error(`Vérification inconnue : ${kind}`);
    return { nom, ok: ok() };
  });
}

/** L'état de départ d'un exercice : des fichiers, et sous `$` des commandes déjà tapées. */
export async function openShell(before: string): Promise<Shell> {
  const { $: typed = "", ...files } = JSON.parse(before || "{}") as Files;
  let shell = freshShell(files);
  for (const line of typed.split("\n").filter(Boolean)) {
    const reply = await type(shell, line, async () => ({ lines: [], failed: false }));
    if (reply.bad) throw new Error(`Préparation du terminal : ${line} → ${reply.out}`);
    shell = reply.shell;
  }
  return { ...shell, history: [] };
}

/** Un programme Node du terminal devient une page isolée : `require` voit ses fichiers. */
export function nodePage(files: Files, entry: string, env: Record<string, string>, engine: string): string {
  const own = Object.fromEntries(Object.entries(files).filter(([path]) => !path.includes("/node_modules/")));
  const data = JSON.stringify({ files: own, entry, env }).replace(/</g, "\\u003c");
  return `<!doctype html><meta charset="utf-8"><script src="${engine}"></script><script>__joue(async()=>{const{files,entry,env}=${data};Object.assign(process.env,env);const native=require,done={};const norm=(p)=>{const o=[];for(const s of p.split("/")){if(s==="..")o.pop();else if(s&&s!==".")o.push(s)}return"/"+o.join("/")};const load=(path)=>{if(done[path])return done[path].exports;const m=done[path]={exports:{}};if(path.endsWith(".json")){return m.exports=JSON.parse(files[path])}const dir=path.slice(0,path.lastIndexOf("/"));const req=(n)=>{if(n==="fs"||n==="node:fs"){const at=(p)=>norm(p.startsWith("/")?p:"/projet/"+p);return{readFileSync:(p)=>{const f=files[at(p)];if(f===undefined)throw Object.assign(new Error("ENOENT: no such file or directory, open '"+p+"'"),{code:"ENOENT"});return f},existsSync:(p)=>at(p) in files}}if(n==="path"||n==="node:path")return{join:(...a)=>norm(a.join("/")),basename:(p)=>p.split("/").pop(),extname:(p)=>(p.match(/\\.[^./]+$/)||[""])[0],dirname:(p)=>p.slice(0,p.lastIndexOf("/"))||"/"};if(!/^[./]/.test(n))return native(n);const p=norm(n.startsWith("/")?n:dir+"/"+n);const f=[p,p+".js",p+".json",p+"/index.js"].find((x)=>x in files);if(!f)throw new Error("Cannot find module '"+n+"'");return load(f)};new Function("require","module","exports","__dirname","__filename",files[path])(req,m,m.exports,dir,path);return m.exports};load(entry)})</script>`;
}
