"""Nothing left behind: every module-level function, class and constant in py/studio is used somewhere, tests aside.

A use is a read of that module's own name: in its file (outside its own definition), through an import of it, as an
attribute of its module, or by getattr. The same word in another module is not a use: eleven names passed the first
version of this test that way (GRID, ids, route...). The connectors are picked by network name and read as `mod.NAME`, so
for them an attribute of any variable counts."""
import ast
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PKG = ROOT / "py" / "studio"


def _module(p: Path) -> str:
    parts = p.relative_to(ROOT / "py").with_suffix("").parts
    return ".".join(parts[:-1] if parts[-1] == "__init__" else parts)


def _defined(tree: ast.Module):
    """(name, the node that defines it)."""
    for node in tree.body:
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
            yield node.name, node
        elif isinstance(node, (ast.Assign, ast.AnnAssign)):
            for target in node.targets if isinstance(node, ast.Assign) else [node.target]:
                yield from ((n.id, node) for n in ast.walk(target) if isinstance(n, ast.Name) and isinstance(n.ctx, ast.Store))


def _uses(module: str, tree: ast.Module, modules: set[str]):
    """Every (module, name) this file reads from another module."""
    alias: dict[str, str] = {}
    for n in ast.walk(tree):
        if isinstance(n, ast.Import):
            for a in n.names:
                if a.name in modules:
                    alias[a.asname or a.name] = a.name
        elif isinstance(n, ast.ImportFrom):
            base = n.module or ""
            if n.level:
                up = module.split(".")[: -n.level]
                base = ".".join([*up, *([n.module] if n.module else [])])
            for a in n.names:
                if f"{base}.{a.name}" in modules:
                    alias[a.asname or a.name] = f"{base}.{a.name}"
                elif base in modules:
                    yield base, a.name
    # `_workflow().apply`: a function that only hands back a module, so it loads on first use
    for f in tree.body:
        if isinstance(f, ast.FunctionDef) and isinstance(last := f.body[-1], ast.Return) and last.value is not None and ast.unparse(last.value) in alias:
            alias[f"{f.name}()"] = alias[ast.unparse(last.value)]
    for n in ast.walk(tree):
        if isinstance(n, ast.Attribute) and (src := ast.unparse(n.value)) in alias:
            yield alias[src], n.attr


def dead_names(trees: dict[str, ast.Module], scripts: dict[str, ast.Module] | None = None) -> list[str]:
    modules = set(trees)
    every = {**trees, **(scripts or {})}
    used = {u for m, t in every.items() for u in _uses(m, t, modules)}
    named = {n.args[1].value for t in every.values() for n in ast.walk(t) if isinstance(n, ast.Call) and isinstance(n.func, ast.Name)
             and n.func.id in ("getattr", "hasattr") and len(n.args) > 1 and isinstance(n.args[1], ast.Constant)}
    attrs = {n.attr for t in every.values() for n in ast.walk(t) if isinstance(n, ast.Attribute)}
    out = []
    for m, t in trees.items():
        reads: dict[str, list[ast.Name]] = {}
        for n in ast.walk(t):
            if isinstance(n, ast.Name) and isinstance(n.ctx, ast.Load):
                reads.setdefault(n.id, []).append(n)
        for name, node in _defined(t):
            inside = {id(n) for n in ast.walk(node)} if not isinstance(node, (ast.Assign, ast.AnnAssign)) else set()
            if (name.startswith("__") or (m, name) in used or name in named or (m.startswith("studio.connectors.") and name in attrs)
                    or any(id(n) not in inside for n in reads.get(name, []))):
                continue
            out.append(f"{m}.{name}")
    return out


def test_every_name_is_used():
    trees = {_module(p): ast.parse(p.read_text(encoding="utf-8")) for p in sorted(PKG.rglob("*.py"))}
    scripts = {p.stem: ast.parse(p.read_text(encoding="utf-8")) for p in sorted((ROOT / "scripts").glob("*.py"))}
    assert dead_names(trees, scripts) == []


def test_the_same_word_in_another_module_is_not_a_use():
    trees = {"studio.a": ast.parse("GRID = 1\ndef loop():\n    return loop()\ndef read():\n    return 2\n"),
             "studio.b": ast.parse("from studio import a\nGRID = 2\nprint(GRID, a.read())\n")}
    assert dead_names(trees) == ["studio.a.GRID", "studio.a.loop"]
