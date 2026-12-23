// Thin bridge between the page and the team's engine. It holds one Board and one Engine and only forwards calls:
// every rule, evaluation and search result comes from engine/*.cpp.
#include <cstdio>
#include <map>
#include <memory>
#include <string>
#include <vector>

#include "engines.h"

#define API(name) extern "C" __attribute__((export_name(name)))

namespace makruk_web { std::map<std::string, std::vector<char>>& files() { static std::map<std::string, std::vector<char>> f; return f; } }

static Board board;
static std::unique_ptr<Engine> engine;
static std::string out;
static char in[4096];

static std::string pv_text(const std::vector<Move>& pv) { std::string s; for (const Move& m : pv) s += (s.empty() ? "" : " ") + move_to_string(m); return s; }

API("input") char* input() { in[sizeof in - 1] = 0; return in; }
API("output") const char* output() { return out.c_str(); }
// Makes room for a model file named in input() and returns where to copy its bytes.
API("add_file") char* add_file(int size) { auto& f = makruk_web::files()[in]; f.resize(size); return f.data(); }
// input(): "A alphabeta", "C mcts", ... the same names as the `use` command.
API("use_engine") int use_engine(int tt_mb) {
    std::string s(in), err; size_t p = s.find(' ');
    engine = make_engine(s.substr(0, p), s.substr(p + 1), "", err, tt_mb); out = err; return engine ? 1 : 0;
}
API("load") int load() { return board.set_fen(in) ? 1 : 0; }
API("play") int play(int from, int to) {
    MoveList l; board.legal_moves(l);
    for (int i = 0; i < l.n; i++) if (l.m[i].from == from && l.m[i].to == to) { board.make(l.m[i]); return 1; }
    return 0;
}
API("undo") int undo() { if (!board.plies()) return 0; board.unmake(); return 1; }
API("state") int state() {
    MoveList l; board.legal_moves(l); std::string mv;
    for (int i = 0; i < l.n; i++) { if (i) mv += ','; mv += std::to_string(l.m[i].from | (l.m[i].to << 6) | ((l.m[i].promo ? 1 : 0) << 12)); }
    std::string q; for (int i = 0; i < 64; i++) { if (i) q += ','; q += std::to_string(board.sq[i]); }
    char t[320];
    std::snprintf(t, sizeof t, "\"side\":%d,\"check\":[%d,%d],\"k\":[%d,%d],\"count\":[%d,%d,%d],\"insufficient\":%d,\"counted\":%d,\"repeated\":%d,\"ply\":%d",
        (int)board.side, board.ksq[0] >= 0 && board.in_check(WHITE), board.ksq[1] >= 0 && board.in_check(BLACK), board.ksq[0], board.ksq[1],
        board.count_mode(), board.count_now(), board.count_limit(), board.draw_insufficient(), board.draw_by_counting(), board.draw_by_repetition(), board.plies());
    out = "{\"fen\":\"" + board.fen() + "\",\"q\":[" + q + "],\"legal\":[" + mv + "]," + t + "}"; return 1;
}
API("evaluate_now") int evaluate_now() { engine->eval->on_root(board); return engine->eval->evaluate(board); }
// Prints the team's `info ...` lines while it runs (the page reads them) and leaves the result in output().
API("think") int think(int ms, int depth) {
    SearchLimits lim; lim.time_ms = ms; if (depth > 0) lim.max_depth = depth;
    engine->searcher->new_game(); engine->searcher->set_verbose(true);
    SearchResult r = engine->searcher->search(board, lim);
    char t[200]; std::snprintf(t, sizeof t, "{\"ok\":%d,\"score\":%d,\"depth\":%d,\"nodes\":%llu,\"ms\":%.0f,\"pv\":\"", r.has_move, r.score, r.depth, (unsigned long long)r.stats.nodes, r.time_ms);
    out = t + pv_text(r.has_move && r.pv.empty() ? std::vector<Move>{r.best} : r.pv) + "\"}"; return 1;
}
