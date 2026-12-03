"""TKT-0304: extract_mcq.py --structured for the few papers whose question split was fixed by hand (splitFixes.json).
usage: extract_fixed.py <qp_pdf> <ms_pdf> <subject> <component> <qp_numbers_json|null> <ms_numbers_json|null>
A list of numbers means: only these are real question starts in that document, every other detected start is a false one (a line that begins with a
number, a page number, a table row). extract_mcq.py is imported and not changed, so the cached digitized papers of every other paper stay valid."""
import json, sys
import extract_mcq as E

def main():
    qp, ms, subject, component, qn, mn = sys.argv[1:7]
    qn, mn = json.loads(qn), json.loads(mn)
    questions = E.parse_structured(qp, subject, component, set(map(str, qn)) if qn else None)
    answers = E.parse_structured(ms, subject, component, set(map(str, mn)) if mn else None)
    print(json.dumps({"questions": questions, "answers": answers}))

if __name__ == "__main__":
    main()
