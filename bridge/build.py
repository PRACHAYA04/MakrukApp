"""Compiles the team's C++ engine for the page.   pip install ziglang
   python3 bridge/build.py path/to/thai-chess-main
Writes js/engine-wasm.js (the compiled engine and models/makruk.nnue). Nothing in the project folder is changed."""
import base64, pathlib, subprocess, sys
here = pathlib.Path(__file__).resolve().parent
team = pathlib.Path(sys.argv[1]).resolve()
src = [team / "engine" / f"{n}.cpp" for n in ("board", "eval", "nnue", "nnue_evaluator", "search", "engines", "mcts", "eval_mlp")]
wasm = here / "engine.wasm"
subprocess.run([sys.executable, "-m", "ziglang", "c++", "-target", "wasm32-wasi", "-mexec-model=reactor", "-O3", "-fno-exceptions", "-s", "-std=c++17",
                "-I", str(here / "compat"), "-iquote", str(team / "engine"), str(here / "engine_api.cpp"), *map(str, src), "-o", str(wasm)], check=True)
b64 = lambda p: base64.b64encode(p.read_bytes()).decode()
(here.parent / "js" / "engine-wasm.js").write_text(
    "// Made by bridge/build.py from the team's engine/*.cpp and models/makruk.nnue. Do not edit.\n"
    f"const ENGINE_WASM = '{b64(wasm)}';\nconst MODEL_FILES = {{ 'models/makruk.nnue': '{b64(team / 'models' / 'makruk.nnue')}' }};\n")
wasm.unlink(); print("Wrote js/engine-wasm.js")
