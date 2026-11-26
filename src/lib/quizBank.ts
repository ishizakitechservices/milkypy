import type { DynamicQuizQuestion } from "./quizGenerator";

export type DifficultyLevel = "beginner" | "intermediate" | "advanced";

interface RawTemplateDraft {
  conceptTag: string;
  type: DynamicQuizQuestion["type"];
  question: string;
  codeSnippet?: string;
  correct: string;
  distractors: string[];
  explanation: string;
  hint: string;
  difficulty: DifficultyLevel;
}

type LessonGeneratorFn = (variantSeed: number) => RawTemplateDraft;

const NAMES = ["Ada", "Maya", "Liam", "Noah", "Zara", "Kenji", "Priya", "Owen", "Nadia", "Kofi", "Tariq", "Elena"];
const FRUITS = ["apple", "mango", "kiwi", "peach", "grape", "melon", "plum", "berry", "lemon", "guava"];
const ITEMS = ["book", "pen", "lamp", "coin", "key", "map", "ring", "card", "bell", "mask"];
const LANGS = ["Python", "MilkyPy", "Code", "Script", "Logic", "Loop", "Data", "Byte", "Node", "Core"];
const VARS = ["score", "total", "count", "points", "level", "price", "limit", "bonus", "rank", "units"];
const FUNCS = ["greet", "ping", "run", "build", "check", "step", "echo", "sync", "tick", "calc"];

function pickAt<T>(arr: readonly T[], index: number): T {
  const len = arr.length;
  return arr[((index % len) + len) % len];
}

// Extract independent pseudo-2D/3D coordinates from monotonic seed s
function coords(s: number, aMod: number, bMod: number, cMod = 1): [number, number, number] {
  const a = s % aMod;
  const q1 = Math.floor(s / aMod);
  const b = q1 % bMod;
  const c = cMod > 1 ? Math.floor(q1 / bMod) % cMod : 0;
  return [a, b, c];
}

function uniqueDistractors(correct: string, candidates: string[]): string[] {
  const out: string[] = [];
  for (const c of candidates) {
    if (c !== correct && !out.includes(c)) {
      out.push(c);
    }
  }
  let pad = 1;
  while (out.length < 3) {
    const fallback = `${correct}_${pad++}`;
    if (fallback !== correct && !out.includes(fallback)) {
      out.push(fallback);
    }
  }
  return out.slice(0, 3);
}

function finalizeDraft(
  draft: RawTemplateDraft,
  lessonId: string,
  topicTitle: string,
  moduleMeta?: { id?: string; title?: string },
  seqIndex = 0
): DynamicQuizQuestion {
  const distractors = uniqueDistractors(draft.correct, draft.distractors);
  const all = [draft.correct, ...distractors];
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [all[i], all[j]] = [all[j], all[i]];
  }
  return {
    id: `qb-${lessonId}-${seqIndex}-${Math.random().toString(36).slice(2, 7)}`,
    lessonId,
    moduleId: moduleMeta?.id,
    moduleTitle: moduleMeta?.title,
    topicTitle,
    conceptTag: draft.conceptTag,
    type: draft.type,
    question: draft.question,
    codeSnippet: draft.codeSnippet,
    options: all,
    correctIndex: all.indexOf(draft.correct),
    explanation: draft.explanation,
    hint: draft.hint,
    difficulty: draft.difficulty,
    source: "procedural",
  };
}

// ============================================================================
// LESSON TEMPLATE BANKS (All 24 Curriculum Lessons — 100+ unique items each)
// ============================================================================

const LESSON_TEMPLATES: Record<string, LessonGeneratorFn[]> = {
  // --------------------------------------------------------------------------
  // MODULE 1: PYTHON BASICS & SYNTAX
  // --------------------------------------------------------------------------
  "lesson-01-01-what-is-python": [
    (s) => {
      const [da, db, dc] = coords(s, 11, 11, 6);
      const a = 2 + da;
      const b = 3 + db;
      const c = 1 + dc;
      const varName = pickAt(VARS, s);
      return {
        conceptTag: "Top-to-Bottom Execution",
        type: "predict-output",
        question: `In what order does Python run these lines, and what prints?`,
        codeSnippet: `${varName} = ${a}\n${varName} = ${varName} + ${b}\nprint(${varName})\n${varName} = ${c}`,
        correct: String(a + b),
        distractors: [String(c), String(a), String(a + b + c)],
        explanation: `Python executes top to bottom. By the time print(${varName}) runs on line 3, ${varName} holds ${a + b}. Assigning ${c} on line 4 happens afterward.`,
        hint: `Trace the value of ${varName} right at the line where print() runs.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [wi, bi] = coords(s, LANGS.length, 2);
      const word = pickAt(LANGS, wi);
      const badFn = bi === 0 ? "Print" : "PRINT";
      return {
        conceptTag: "Case Sensitivity",
        type: "find-bug",
        question: `Why does this beginner Python snippet fail instead of printing "${word}"?`,
        codeSnippet: `${badFn}("${word}")`,
        correct: `NameError: Python is case-sensitive, so ${badFn} is not print`,
        distractors: [
          `Strings must use single quotes instead of double quotes`,
          `Missing semicolon at the end of the line`,
          `Parentheses are optional in Python 3`,
        ],
        explanation: `Python treats uppercase and lowercase names differently. The built-in function is lowercase print(), so ${badFn} triggers a NameError.`,
        hint: `Check the exact capitalization of the function name.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [dn, dm, vi] = coords(s, 9, 9, VARS.length);
      const n = 10 + dn;
      const m = 5 + dm;
      const v = pickAt(VARS, vi);
      const capV = v[0].toUpperCase() + v.slice(1);
      return {
        conceptTag: "Case Sensitivity",
        type: "predict-output",
        question: `What does Python print when two variables differ only by capitalization?`,
        codeSnippet: `${v} = ${n}\n${capV} = ${m}\nprint(${v})`,
        correct: String(n),
        distractors: [String(m), String(n + m), "NameError"],
        explanation: `Because Python is case-sensitive, ${v} and ${capV} are completely separate variables. Line 3 prints ${v}, which is ${n}.`,
        hint: `Does capitalizing the first letter overwrite the lowercase variable?`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [i1, i2, ind] = coords(s, ITEMS.length, FRUITS.length, 2);
      const msg1 = pickAt(ITEMS, i1);
      const msg2 = pickAt(FRUITS, i2);
      const extraIndent = ind === 0 ? "  " : "    ";
      return {
        conceptTag: "Indentation Syntax",
        type: "find-bug",
        question: `What happens when Python runs the second line below?`,
        codeSnippet: `print("${msg1}")\n${extraIndent}print("${msg2}")`,
        correct: "IndentationError: unexpected indent",
        distractors: [`Prints ${msg1} then ${msg2}`, `SyntaxError: missing colon`, `Ignores the second line`],
        explanation: `Top-level statements in Python must start at column 0 unless inside a block (like if or def). Extra leading spaces raise IndentationError.`,
        hint: `Notice the spaces before the second print().`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [i1, i2] = coords(s, NAMES.length, ITEMS.length);
      const w1 = pickAt(NAMES, i1);
      const w2 = pickAt(ITEMS, i2);
      return {
        conceptTag: "Sequential Output",
        type: "predict-output",
        question: `What exact output does this two-line Python script produce?`,
        codeSnippet: `print("${w1}")\nprint("${w2}")`,
        correct: `${w1}\\n${w2}`,
        distractors: [`${w1} ${w2}`, `${w1}${w2}`, `"${w1}" "${w2}"`],
        explanation: `Each print() call finishes with a newline by default, so "${w1}" appears on line 1 and "${w2}" on line 2.`,
        hint: `Each print() starts a new line automatically.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [vi, ni] = coords(s, VARS.length, 9);
      const ident = `${pickAt(VARS, vi)}_${1 + ni}`;
      return {
        conceptTag: "Strings vs Identifiers",
        type: "find-bug",
        question: `What error occurs if you forget quotes around a word inside print()?`,
        codeSnippet: `print(${ident})`,
        correct: `NameError: name '${ident}' is not defined`,
        distractors: [`Prints ${ident} as text`, `TypeError`, `IndentationError`],
        explanation: `Without quotes, Python treats ${ident} as a variable name. Since no variable named ${ident} exists yet, Python raises a NameError.`,
        hint: `Text literals need quotation marks; unquoted words are variable lookups.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const exts = [
        { q: "What file extension is standard for Python source scripts?", ok: ".py", bad: [".pt", ".js", ".pyt"] },
        { q: "Which command typically runs a Python 3 script named app.py in a terminal?", ok: "python3 app.py", bad: ["compile app.py", "run --py app", "node app.py"] },
        { q: "How does Python group code inside blocks like if statements and functions?", ok: "Consistent indentation (spaces)", bad: ["Curly braces { }", "BEGIN and END keywords", "Semicolons at line ends"] },
        { q: "In Python, which symbol starts a single-line comment that Python ignores?", ok: "#", bad: ["//", "<!--", "--"] },
      ];
      const files = ["script.py", "main.py", "lesson.py", "bot.py", "calc.py", "game.py", "quiz.py", "app.py"];
      const [ei, fi] = coords(s, exts.length, files.length);
      const item = pickAt(exts, ei);
      const ctx = pickAt(files, fi);
      const qText = item.ok === "python3 app.py" ? item.q.replace("app.py", ctx) : `${item.q} (File: ${ctx})`;
      const okAns = item.ok === "python3 app.py" ? `python3 ${ctx}` : item.ok;
      const badAns = item.ok === "python3 app.py" ? item.bad.map((b) => b.replace("app.py", ctx).replace("app", ctx)) : item.bad;
      return {
        conceptTag: "Python Fundamentals",
        type: "multiple-choice",
        question: qText,
        correct: okAns,
        distractors: badAns,
        explanation: `Standard Python scripts use the .py extension, run with python3 <file>, use indentation for blocks, and use # for comments.`,
        hint: `Think about standard Python 3 workflow and syntax.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [da, db, mi] = coords(s, 12, 12, 2);
      const a = 1 + da;
      const b = 2 + db;
      const missing = mi === 0 ? `print("${a + b}"` : `print("${a} + ${b}`;
      return {
        conceptTag: "Syntax Errors",
        type: "find-bug",
        question: `What kind of error stops this Python line before it even starts running?`,
        codeSnippet: missing,
        correct: "SyntaxError",
        distractors: ["ZeroDivisionError", "NameError", "Runs cleanly and prints text"],
        explanation: `Every opening quote and parenthesis must have a matching closing partner; otherwise Python stops parsing with a SyntaxError.`,
        hint: `Count opening vs closing parentheses and quotes.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [dn, wi] = coords(s, 15, LANGS.length);
      const n = 2 + dn;
      const word = pickAt(LANGS, wi);
      return {
        conceptTag: "Code Completion",
        type: "code-fill",
        question: `Which line correctly outputs ${word} ${n} using Python 3?`,
        codeSnippet: `# Output: ${word} ${n}\n____`,
        correct: `print("${word}", ${n})`,
        distractors: [`echo "${word} ${n}"`, `print "${word}", ${n}`, `console.log("${word}", ${n})`],
        explanation: `In Python 3, print() requires parentheses around its arguments: print("${word}", ${n}).`,
        hint: `Remember Python 3 uses print(...) with parentheses.`,
        difficulty: "beginner",
      };
    },
  ],

  "lesson-01-02-the-print-function": [
    (s) => {
      const seps = ["-", "/", "::", " | ", "_", " -> ", "~", "+"];
      const [i1, i2, si] = coords(s, NAMES.length, FRUITS.length, seps.length);
      const w1 = pickAt(NAMES, i1);
      const w2 = pickAt(FRUITS, i2);
      const sep = pickAt(seps, si);
      return {
        conceptTag: "print() sep parameter",
        type: "predict-output",
        question: `What does print() output with sep="${sep}"?`,
        codeSnippet: `print("${w1}", "${w2}", sep="${sep}")`,
        correct: `${w1}${sep}${w2}`,
        distractors: [`${w1} ${w2}`, `${w1}${w2}`, `${w1} ${sep} ${w2}`],
        explanation: `The sep argument replaces the default single space between multiple arguments passed to print().`,
        hint: `sep stands for separator between positional arguments.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const ends = [" ", "-", " -> ", "...", "!", ": "];
      const [i1, i2, ei] = coords(s, ITEMS.length, LANGS.length, ends.length);
      const w1 = pickAt(ITEMS, i1);
      const w2 = pickAt(LANGS, i2);
      const endStr = pickAt(ends, ei);
      return {
        conceptTag: "print() end parameter",
        type: "predict-output",
        question: `What is printed across these two print() calls?`,
        codeSnippet: `print("${w1}", end="${endStr}")\nprint("${w2}")`,
        correct: `${w1}${endStr}${w2}`,
        distractors: [`${w1}\\n${w2}`, `${w1} ${w2}`, `${w1}${endStr}\\n${w2}`],
        explanation: `Setting end="${endStr}" replaces the trailing newline on the first print(), so "${w2}" continues on the same line right after "${endStr}".`,
        hint: `The first print() does not jump to a new line when end is overridden.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [i1, dn] = coords(s, NAMES.length, 30);
      const w1 = pickAt(NAMES, i1);
      const n = 10 + dn;
      return {
        conceptTag: "Multiple Arguments",
        type: "predict-output",
        question: `What appears on screen when passing two values separated by a comma to print()?`,
        codeSnippet: `print("${w1}", ${n})`,
        correct: `${w1} ${n}`,
        distractors: [`${w1}${n}`, `${w1}, ${n}`, "TypeError"],
        explanation: `By default, print() inserts one space (sep=" ") between each argument and handles mixed types like str and int automatically.`,
        hint: `Default sep in print() is a single space.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const chars = ["*", "-", "=", "#", "+", "~", "!"];
      const [ci, cn] = coords(s, chars.length, 7);
      const ch = pickAt(chars, ci);
      const count = 2 + cn;
      return {
        conceptTag: "String Repetition in print()",
        type: "predict-output",
        question: `What does printing a string multiplied by ${count} produce?`,
        codeSnippet: `print("${ch}" * ${count})`,
        correct: ch.repeat(count),
        distractors: [`${ch} * ${count}`, `TypeError`, ch.repeat(count + 1)],
        explanation: `Multiplying a string by integer ${count} repeats that string ${count} times: "${ch.repeat(count)}".`,
        hint: `In Python, "x" * 3 evaluates to "xxx".`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [i1, i2] = coords(s, FRUITS.length, ITEMS.length);
      const w1 = pickAt(FRUITS, i1);
      const w2 = pickAt(ITEMS, i2);
      return {
        conceptTag: "Newline Escape \\n",
        type: "predict-output",
        question: `How many lines of output are printed by this single call?`,
        codeSnippet: `print("${w1}\\n${w2}")`,
        correct: `2 lines (${w1} then ${w2})`,
        distractors: [`1 line (${w1}\\n${w2})`, `1 line (${w1} ${w2})`, `SyntaxError`],
        explanation: `\\n inside a string is the newline escape character, breaking the output into two separate lines.`,
        hint: `\\n inserts a line break inside a string.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const w = pickAt(NAMES, s);
      const tag = 1 + Math.floor(s / NAMES.length);
      return {
        conceptTag: "Quote Matching",
        type: "find-bug",
        question: `Why does this print() call raise a SyntaxError?`,
        codeSnippet: `print("${w}${tag}')`,
        correct: `Opening double quote " does not match closing single quote '`,
        distractors: [
          `print() only accepts single quotes`,
          `You must pass two arguments to print()`,
          `Missing end="" argument`,
        ],
        explanation: `A string that opens with " must close with ", and one opened with ' must close with '. Mixing them causes an unterminated string SyntaxError.`,
        hint: `Look closely at the two quote characters.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const seps = [":", "-", "/", "|"];
      const [da, db, si] = coords(s, 9, 15, seps.length);
      const a = 1 + da;
      const b = 10 + db;
      const sep = pickAt(seps, si);
      return {
        conceptTag: "Fill print() Parameters",
        type: "code-fill",
        question: `Which print() call outputs exactly "${a}${sep}${b}"?`,
        codeSnippet: `a = ${a}\nb = ${b}\n# Output: ${a}${sep}${b}`,
        correct: `print(a, b, sep="${sep}")`,
        distractors: [`print(a, b, end="${sep}")`, `print(a + "${sep}" + b)`, `print(a, "${sep}", b)`],
        explanation: `print(a, b, sep="${sep}") converts each value and joins them using "${sep}" with no extra spaces.`,
        hint: `You cannot add integers to strings with +, and print(a, "${sep}", b) would add extra spaces.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const seps = [",", "|", "-"];
      const ends = ["!", ".", "?"];
      const [i1, i2, si] = coords(s, LANGS.length, NAMES.length, seps.length);
      const ei = Math.floor(s / (LANGS.length * NAMES.length)) % ends.length;
      const a = pickAt(LANGS, i1);
      const b = pickAt(NAMES, i2);
      const sep = pickAt(seps, si);
      const end = pickAt(ends, ei);
      return {
        conceptTag: "Combined sep and end",
        type: "predict-output",
        question: `What does combining sep and end produce?`,
        codeSnippet: `print("${a}", "${b}", sep="${sep}", end="${end}")`,
        correct: `${a}${sep}${b}${end}`,
        distractors: [`${a} ${b}${end}`, `${a}${sep}${b}`, `${a}${end}${b}${sep}`],
        explanation: `sep="${sep}" goes between "${a}" and "${b}", while end="${end}" is appended once at the very end.`,
        hint: `sep joins arguments; end finishes the call.`,
        difficulty: "beginner",
      };
    },
  ],

  "lesson-01-03-numbers-and-math": [
    (s) => {
      const [db, dq, dr] = coords(s, 7, 9, 5);
      const b = 2 + db;
      const q = 2 + dq;
      const r = 1 + (dr % (b - 1 || 1));
      const a = b * q + r;
      return {
        conceptTag: "Floor Division (//)",
        type: "predict-output",
        question: `What does floor division (//) print?`,
        codeSnippet: `print(${a} // ${b})`,
        correct: String(q),
        distractors: [(a / b).toFixed(2).replace(/0+$/, "").replace(/\.$/, ".0"), String(q + 1), String(r)],
        explanation: `${a} divided by ${b} is ${(a / b).toFixed(2)}. Floor division // discards the fractional remainder and returns integer ${q}.`,
        hint: `// gives the whole-number quotient without remainder.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [db, dq, dr] = coords(s, 7, 8, 6);
      const b = 3 + db;
      const q = 2 + dq;
      const r = dr % b;
      const a = b * q + r;
      return {
        conceptTag: "Modulo Operator (%)",
        type: "predict-output",
        question: `What remainder does the modulo operator (%) return?`,
        codeSnippet: `print(${a} % ${b})`,
        correct: String(r),
        distractors: [String(q), String(b - r), "0.0"],
        explanation: `${a} = ${b} * ${q} + ${r}, so the remainder after dividing ${a} by ${b} is ${r}.`,
        hint: `% returns the remainder after integer division.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [db, de] = coords(s, 8, 3);
      const base = 2 + db;
      const exp = 2 + de;
      const ans = Math.pow(base, exp);
      return {
        conceptTag: "Exponentiation (**)",
        type: "predict-output",
        question: `What does ** compute in Python?`,
        codeSnippet: `print(${base} ** ${exp})`,
        correct: String(ans),
        distractors: [String(base * exp), String(base ^ exp), String(Math.pow(exp, base))],
        explanation: `In Python, ** raises the left number to the power of the right number: ${base}^${exp} = ${ans}.`,
        hint: `** means exponentiation (power), not multiplication.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [da, db, dc] = coords(s, 8, 7, 6);
      const a = 2 + da;
      const b = 2 + db;
      const c = 2 + dc;
      const ans = a + b * c;
      return {
        conceptTag: "Order of Operations",
        type: "predict-output",
        question: `Following operator precedence, what is printed?`,
        codeSnippet: `print(${a} + ${b} * ${c})`,
        correct: String(ans),
        distractors: [String((a + b) * c), String(a * b + c), String(a + b + c)],
        explanation: `Multiplication (*) runs before addition (+): ${b} * ${c} = ${b * c}, then ${a} + ${b * c} = ${ans}.`,
        hint: `Remember PEMDAS: * happens before +.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [da, db, dc] = coords(s, 7, 7, 5);
      const a = 1 + da;
      const b = 2 + db;
      const c = 2 + dc;
      const ans = (a + b) * c;
      return {
        conceptTag: "Parentheses Precedence",
        type: "predict-output",
        question: `How do parentheses change the result here?`,
        codeSnippet: `print((${a} + ${b}) * ${c})`,
        correct: String(ans),
        distractors: [String(a + b * c), String(a * c + b), String(a + b + c)],
        explanation: `Parentheses are evaluated first: (${a} + ${b}) = ${a + b}, then ${a + b} * ${c} = ${ans}.`,
        hint: `Evaluate inside ( ) before multiplying.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [db, dk] = coords(s, 7, 9);
      const b = 2 + db;
      const k = 2 + dk;
      const a = b * k;
      return {
        conceptTag: "True Division Return Type",
        type: "predict-output",
        question: `Even when division is exact, what does single-slash / output?`,
        codeSnippet: `print(${a} / ${b})`,
        correct: `${k}.0`,
        distractors: [String(k), `"${k}.0"`, "ZeroDivisionError"],
        explanation: `Single-slash division (/) in Python 3 always produces a float, so ${a} / ${b} prints ${k}.0.`,
        hint: `/ always returns a float, whereas // returns an int for integer inputs.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [da, vi] = coords(s, 30, VARS.length);
      const a = 5 + da;
      const v = pickAt(VARS, vi);
      return {
        conceptTag: "Division by Zero",
        type: "find-bug",
        question: `What happens when Python evaluates this expression?`,
        codeSnippet: `${v} = ${a} / 0\nprint(${v})`,
        correct: "ZeroDivisionError",
        distractors: ["Prints 0", "Prints inf", "SyntaxError"],
        explanation: `Dividing any number by 0 using /, //, or % raises a runtime ZeroDivisionError in Python.`,
        hint: `Mathematically and in Python, division by zero is undefined.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [da, db] = coords(s, 7, 6);
      const a = 2 + da;
      const b = 2 + db;
      return {
        conceptTag: "Bitwise XOR vs Power Trap",
        type: "find-bug",
        question: `A student wrote ${a} ^ ${b} expecting ${Math.pow(a, b)}. What should they use instead in Python?`,
        codeSnippet: `power = ${a} ^ ${b}`,
        correct: `${a} ** ${b} (^ is bitwise XOR in Python, not exponent)`,
        distractors: [`${a} ^^ ${b}`, `pow(${a} ^ ${b})`, `${a} *^ ${b}`],
        explanation: `In Python, ^ is bitwise XOR rather than exponentiation. Use ** (double asterisk) for powers.`,
        hint: `Python uses double asterisks for exponents.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [dx, dd] = coords(s, 25, 5);
      const x = 10 + dx;
      const d = 3 + dd;
      const rem = x % d;
      return {
        conceptTag: "Choose Right Math Operator",
        type: "code-fill",
        question: `Which operator fills the blank to print the remainder ${rem}?`,
        codeSnippet: `print(${x} ___ ${d})  # Prints ${rem}`,
        correct: "%",
        distractors: ["//", "/", "**"],
        explanation: `${x} % ${d} evaluates to ${rem} because % returns the division remainder.`,
        hint: `Pick the modulo operator.`,
        difficulty: "beginner",
      };
    },
  ],

  "lesson-01-04-comments": [
    (s) => {
      const [da, db, vi] = coords(s, 15, 15, VARS.length);
      const a = 10 + da;
      const b = 55 + db;
      const v = pickAt(VARS, vi);
      return {
        conceptTag: "Commenting Out Code",
        type: "predict-output",
        question: `What does Python print when the second assignment is commented out?`,
        codeSnippet: `${v} = ${a}\n# ${v} = ${b}\nprint(${v})`,
        correct: String(a),
        distractors: [String(b), String(a + b), "SyntaxError"],
        explanation: `Lines starting with # are completely ignored by Python, so ${v} keeps its original value of ${a}.`,
        hint: `Any code after # on the same line does not execute.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [da, db, dc] = coords(s, 12, 12, 10);
      const a = 3 + da;
      const b = 4 + db;
      const c = 100 + dc;
      return {
        conceptTag: "Inline Comments",
        type: "predict-output",
        question: `What value is printed when there is an inline # comment?`,
        codeSnippet: `x = ${a} + ${b} # add ${c}\nprint(x)`,
        correct: String(a + b),
        distractors: [String(a + b + c), String(c), "SyntaxError"],
        explanation: `Python executes x = ${a} + ${b} (${a + b}) and ignores everything from # to the end of that line.`,
        hint: `Only the code to the left of # runs.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [ii, dn] = coords(s, ITEMS.length, 40);
      const tag = pickAt(ITEMS, ii);
      const num = 1 + dn;
      return {
        conceptTag: "# Inside Strings",
        type: "predict-output",
        question: `Is # treated as a comment when it sits inside quotes?`,
        codeSnippet: `label = "${tag} #${num}"\nprint(label)`,
        correct: `${tag} #${num}`,
        distractors: [tag, `${tag} `, "SyntaxError"],
        explanation: `Inside a string literal, # is an ordinary character—not a comment marker—so "${tag} #${num}" prints in full.`,
        hint: `Quotes protect # from starting a comment.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [i1, i2, i3] = coords(s, NAMES.length, FRUITS.length, LANGS.length);
      const a = pickAt(NAMES, i1);
      const b = pickAt(FRUITS, i2);
      const c = pickAt(LANGS, i3);
      return {
        conceptTag: "Tracing Active Prints",
        type: "predict-output",
        question: `Which output lines actually print?`,
        codeSnippet: `print("${a}")\n# print("${b}")\nprint("${c}")`,
        correct: `${a}\\n${c}`,
        distractors: [`${a}\\n${b}\\n${c}`, `${b}`, `${a}`],
        explanation: `Line 2 is commented out with #, so only "${a}" and "${c}" are printed.`,
        hint: `Skip lines starting with #.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [dv, bi] = coords(s, 30, 2);
      const badStyle = bi === 0 ? "// increment counter" : "/* increment counter */";
      const val = 1 + dv;
      return {
        conceptTag: "Invalid Comment Syntax",
        type: "find-bug",
        question: `Why does this Python snippet raise a SyntaxError?`,
        codeSnippet: `${badStyle}\nx = ${val}`,
        correct: `Python uses # for comments, not // or /* */`,
        distractors: [`Comments cannot be placed before variables`, `x must be in quotes`, `IndentationError`],
        explanation: `Unlike JavaScript or C++, Python does not support // or /* */ comments. Starting a line with ${badStyle.slice(0, 2)} causes a SyntaxError.`,
        hint: `Check the comment symbol used at the top.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [da, db, dc] = coords(s, 10, 10, 4);
      const a = 5 + da;
      const b = 20 + db;
      const c = 2 + dc;
      return {
        conceptTag: "Multi-line Comment Trace",
        type: "predict-output",
        question: `Trace the active statements carefully. What prints?`,
        codeSnippet: `val = ${a}\n# val = ${b}\nval = val * ${c} # double check\nprint(val)`,
        correct: String(a * c),
        distractors: [String(b * c), String(a), String(b)],
        explanation: `val starts at ${a}, line 2 is ignored, and line 3 sets val = ${a} * ${c} = ${a * c}.`,
        hint: `Ignore line 2 and the inline comment on line 3.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const descs = ["Store user age", "Total items", "Reset score", "Tax rate", "Max speed", "Base price"];
      const [di, dv] = coords(s, descs.length, 30);
      const desc = pickAt(descs, di);
      const val = 10 + dv;
      return {
        conceptTag: "Writing Valid Comments",
        type: "code-fill",
        question: `Which option adds a valid Python comment above the assignment?`,
        codeSnippet: `____ ${desc}\nvalue = ${val}`,
        correct: "#",
        distractors: ["//", "--", "<!--"],
        explanation: `Every single-line comment in Python starts with #.`,
        hint: `Which character marks a comment in Python?`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [vi, di] = coords(s, VARS.length, 10);
      const v = `${pickAt(VARS, vi)}_${di + 1}`;
      return {
        conceptTag: "Purpose of Comments",
        type: "multiple-choice",
        question: `What happens to # comments when Python executes "${v}.py"?`,
        correct: "Python ignores them completely; they are only for human readers",
        distractors: [
          "Python prints them to a hidden log file",
          "They slow down variable assignments",
          "They automatically rename variables",
        ],
        explanation: `Comments are stripped/ignored during execution and exist solely to document why code works the way it does.`,
        hint: `Comments never change program output.`,
        difficulty: "beginner",
      };
    },
  ],

  // --------------------------------------------------------------------------
  // MODULE 2: VARIABLES & CORE DATA TYPES
  // --------------------------------------------------------------------------
  "lesson-02-01-creating-variables": [
    (s) => {
      const [da, db, vi] = coords(s, 15, 15, VARS.length);
      const a = 4 + da;
      const b = 30 + db;
      const v = pickAt(VARS, vi);
      return {
        conceptTag: "Variable Reassignment",
        type: "predict-output",
        question: `What value is printed after reassigning ${v}?`,
        codeSnippet: `${v} = ${a}\n${v} = ${b}\nprint(${v})`,
        correct: String(b),
        distractors: [String(a), String(a + b), `${a} ${b}`],
        explanation: `Reassigning ${v} = ${b} replaces the previous value (${a}) with ${b}.`,
        hint: `A variable holds its most recently assigned value.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [da, dadd, dmul] = coords(s, 12, 9, 4);
      const a = 5 + da;
      const add = 2 + dadd;
      const mul = 2 + dmul;
      const v = pickAt(VARS, Math.floor(s / 12) % VARS.length);
      const ans = (a + add) * mul;
      return {
        conceptTag: "Self-Updating & Augmented Assignment",
        type: "predict-output",
        question: `What is the final value of ${v}?`,
        codeSnippet: `${v} = ${a}\n${v} += ${add}\n${v} *= ${mul}\nprint(${v})`,
        correct: String(ans),
        distractors: [String(a + add * mul), String(a), String(a + add)],
        explanation: `${v} starts at ${a}, becomes ${a + add} after += ${add}, and becomes ${a + add} * ${mul} = ${ans} after *= ${mul}.`,
        hint: `Apply each += and *= step in order.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [dx0, dx1] = coords(s, 18, 18);
      const x0 = 5 + dx0;
      const x1 = 40 + dx1;
      return {
        conceptTag: "Immutable Variable Copying",
        type: "predict-output",
        question: `Does changing x later also change y?`,
        codeSnippet: `x = ${x0}\ny = x\nx = ${x1}\nprint(x, y)`,
        correct: `${x1} ${x0}`,
        distractors: [`${x1} ${x1}`, `${x0} ${x0}`, `${x0} ${x1}`],
        explanation: `y = x binds y to the integer ${x0}. Rebinding x = ${x1} leaves y pointing to ${x0}.`,
        hint: `Integers are immutable; reassigning x does not overwrite y.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [da, db] = coords(s, 15, 18);
      const a = 1 + da;
      const b = 20 + db;
      return {
        conceptTag: "Tuple Swap",
        type: "predict-output",
        question: `What does Python's parallel swap output?`,
        codeSnippet: `a, b = ${a}, ${b}\na, b = b, a\nprint(a, b)`,
        correct: `${b} ${a}`,
        distractors: [`${a} ${b}`, `${b} ${b}`, `${a} ${a}`],
        explanation: `Python evaluates the right-hand side (${b}, ${a}) first and unpacks into a and b, cleanly swapping them.`,
        hint: `a, b = b, a swaps both values in one step.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [dn, dk] = coords(s, 14, 12);
      const n = 3 + dn;
      const k = 2 + dk;
      return {
        conceptTag: "Chained Assignment",
        type: "predict-output",
        question: `What does this chained assignment print?`,
        codeSnippet: `p = q = ${n}\np += ${k}\nprint(p, q)`,
        correct: `${n + k} ${n}`,
        distractors: [`${n + k} ${n + k}`, `${n} ${n}`, "SyntaxError"],
        explanation: `Both p and q start bound to ${n}. Then p += ${k} rebinds p to ${n + k}, while q stays ${n}.`,
        hint: `p += ${k} creates a new int object for p without changing q.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [vi, dv, mode] = coords(s, VARS.length, 15, 2);
      const v = pickAt(VARS, vi);
      const val = 10 + dv;
      const style = mode === 0 ? `${val} = ${v}` : `print(${v}_temp)\n${v}_temp = ${val}`;
      const ans =
        mode === 0
          ? "SyntaxError: cannot assign to a literal number on the left of ="
          : `NameError: ${v}_temp is used before it is assigned`;
      return {
        conceptTag: "Assignment Errors",
        type: "find-bug",
        question: `What error does this variable code produce?`,
        codeSnippet: style,
        correct: ans,
        distractors: [
          `TypeError: int cannot be converted`,
          `Prints ${val} normally`,
          `IndentationError`,
        ],
        explanation:
          mode === 0
            ? `The target variable must always go on the left of = (e.g., ${v} = ${val}).`
            : `Variables must be created before you read them in print().`,
        hint: `Check the order of lines / sides of =.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [i1, i2] = coords(s, NAMES.length, LANGS.length);
      const a = pickAt(NAMES, i1);
      const b = pickAt(LANGS, i2);
      return {
        conceptTag: "String Variable Reassignment",
        type: "predict-output",
        question: `What string is printed at the end?`,
        codeSnippet: `msg = "${a}"\nmsg = msg + " ${b}"\nprint(msg)`,
        correct: `${a} ${b}`,
        distractors: [`${b} ${a}`, `${a}`, `msg ${b}`],
        explanation: `msg starts as "${a}" and gets concatenated with " ${b}", resulting in "${a} ${b}".`,
        hint: `+ joins two strings end to end.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [ds, dp] = coords(s, 20, 15);
      const start = 50 + ds;
      const spent = 10 + dp;
      return {
        conceptTag: "Updating Variables",
        type: "code-fill",
        question: `Which line reduces wallet by ${spent} and prints ${start - spent}?`,
        codeSnippet: `wallet = ${start}\n____\nprint(wallet)`,
        correct: `wallet -= ${spent}`,
        distractors: [`wallet = -${spent}`, `wallet - ${spent}`, `${spent} -= wallet`],
        explanation: `wallet -= ${spent} is shorthand for wallet = wallet - ${spent}, changing wallet from ${start} to ${start - spent}.`,
        hint: `An assignment (= or -=) is needed to update the variable.`,
        difficulty: "beginner",
      };
    },
  ],

  "lesson-02-02-variable-names": [
    (s) => {
      const badNames = [
        "2nd_score", "user-name", "max level", "class", "for", "total$", "@handle", "9lives",
        "1st_place", "rate%", "item-id", "return", "break", "first name", "3x_boost", "try",
      ];
      const [bi, ni, vi] = coords(s, badNames.length, 9, 4);
      const bad = pickAt(badNames, bi);
      const v1 = `item_${1 + ni}`;
      const v2 = `_temp_${pickAt(["id", "val", "key", "sum"], vi)}`;
      const v3 = `userAge${1 + (ni % 5)}`;
      return {
        conceptTag: "Invalid Identifiers",
        type: "multiple-choice",
        question: `Which of these variable names is INVALID in Python and causes a SyntaxError?`,
        correct: bad,
        distractors: [v1, v2, v3],
        explanation: `"${bad}" is invalid because Python variable names cannot start with digits, contain spaces/hyphens/symbols like $/@/%, or match reserved keywords.`,
        hint: `Only letters, digits, and underscores are allowed—and never starting with a digit or matching a Python keyword.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const goodNames = [
        "player_health", "_cache", "level2_score", "MAX_RETRIES", "item_count_1",
        "user_id", "_buffer", "step_3", "TOTAL_XP", "score_v2",
      ];
      const [gi, num] = coords(s, goodNames.length, 9);
      const good = pickAt(goodNames, gi);
      const n = 1 + num;
      return {
        conceptTag: "Valid Identifiers",
        type: "multiple-choice",
        question: `Which of these is a VALID Python variable name?`,
        correct: good,
        distractors: [`${n}_points`, `my-value-${n}`, `def`],
        explanation: `"${good}" uses only letters, underscores, and non-leading digits and is not a Python keyword.`,
        hint: `Look for an option with no hyphens, no leading digit, and not a keyword.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const words = ["rank", "tier", "unit", "mark", "band", "zone", "step", "rate"];
      const [da, db, wi] = coords(s, 10, 10, words.length);
      const a = 5 + da;
      const b = 2 + db;
      const word = pickAt(words, wi);
      const upperWord = word.toUpperCase();
      return {
        conceptTag: "Case-Sensitive Variables",
        type: "predict-output",
        question: `What does this code print?`,
        codeSnippet: `${word} = ${a}\n${upperWord} = ${b}\nprint(${word} + ${upperWord})`,
        correct: String(a + b),
        distractors: [String(b * 2), String(a * 2), "NameError"],
        explanation: `${word} (${a}) and ${upperWord} (${b}) are two distinct variables in Python, so their sum is ${a + b}.`,
        hint: `Uppercase and lowercase names do not overwrite each other.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const badLeft = ["player-hp", "1st_place", "total score", "while", "2nd-try", "for", "max-val", "user age"];
      const [bi, dn] = coords(s, badLeft.length, 25);
      const v = pickAt(badLeft, bi);
      const n = 10 + dn;
      return {
        conceptTag: "Naming Syntax Bugs",
        type: "find-bug",
        question: `Why does assigning to "${v}" crash with a SyntaxError?`,
        codeSnippet: `${v} = ${n}\nprint(${v})`,
        correct: `"${v}" violates Python identifier naming rules`,
        distractors: [
          `${n} is too large for an integer`,
          `print() cannot print numbers directly`,
          `You must declare variables with var first`,
        ],
        explanation: `"${v}" is not a valid Python identifier (hyphens mean subtraction, spaces separate tokens, digits cannot lead, and keywords cannot be assigned).`,
        hint: `Inspect the left-hand variable name.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const pairs = [
        { concept: "user first name", snake: "user_first_name", bad: ["UserFirstName", "user-first-name", "user first name"] },
        { concept: "high score", snake: "high_score", bad: ["HighScore", "high-score", "1high_score"] },
        { concept: "max retries", snake: "max_retries", bad: ["maxRetries", "max-retries", "max retries"] },
        { concept: "total price", snake: "total_price", bad: ["TotalPrice", "total-price", "total$price"] },
        { concept: "login attempts", snake: "login_attempts", bad: ["loginAttempts", "login-attempts", "2login_attempts"] },
        { concept: "item count", snake: "item_count", bad: ["itemCount", "item-count", "item count"] },
        { concept: "player level", snake: "player_level", bad: ["PlayerLevel", "player-level", "1player_level"] },
        { concept: "quiz timer", snake: "quiz_timer", bad: ["quizTimer", "quiz-timer", "quiz timer"] },
      ];
      const [pi, ctxIdx] = coords(s, pairs.length, 6);
      const p = pickAt(pairs, pi);
      return {
        conceptTag: "PEP 8 snake_case",
        type: "code-fill",
        question: `Which variable name follows Python's PEP 8 snake_case convention for "${p.concept}" (rule #${ctxIdx + 1})?`,
        correct: p.snake,
        distractors: p.bad,
        explanation: `PEP 8 recommends lowercase words separated by underscores (snake_case) like ${p.snake} for Python variables.`,
        hint: `Lowercase words joined by _ underscores.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [dv, vi] = coords(s, 30, VARS.length);
      const val = 10 + dv;
      const priv = `_${pickAt(VARS, vi)}`;
      return {
        conceptTag: "Leading Underscore Variables",
        type: "predict-output",
        question: `Is a leading underscore allowed in a variable name?`,
        codeSnippet: `${priv} = ${val}\nprint(${priv})`,
        correct: String(val),
        distractors: ["SyntaxError", "NameError", "None"],
        explanation: `Yes! Variable names in Python can start with an underscore (_) or a letter—only starting with a digit is forbidden.`,
        hint: `Leading underscores are valid in Python identifiers.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const kws = ["if", "else", "elif", "while", "def", "return", "import", "True", "for", "class", "and", "or", "not", "in", "try", "except"];
      const [ki, dn] = coords(s, kws.length, 10);
      const kw = pickAt(kws, ki);
      return {
        conceptTag: "Reserved Keywords",
        type: "multiple-choice",
        question: `Why can't you create a variable named "${kw}" in Python?`,
        codeSnippet: `${kw} = ${5 + dn}`,
        correct: `"${kw}" is a reserved Python keyword`,
        distractors: [
          `It is shorter than 8 characters`,
          `Keywords only work inside functions`,
          `${5 + dn} must be written as ${5 + dn}.0`,
        ],
        explanation: `Reserved keywords like "${kw}" have special meaning in Python grammar and cannot be used as variable names.`,
        hint: `Python forbids using syntax keywords as variable names.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const consts = ["MAX_SCORE", "DEFAULT_PORT", "TAX_RATE", "MIN_AGE", "MAX_USERS", "BASE_HP", "TICK_MS"];
      const [ci, dn] = coords(s, consts.length, 10);
      const maxN = 50 + dn * 5;
      const constName = pickAt(consts, ci);
      return {
        conceptTag: "Constant Naming Convention",
        type: "multiple-choice",
        question: `In Python, what does an ALL_CAPS variable like ${constName} = ${maxN} signal to programmers?`,
        correct: "It is intended as a constant that should not be changed",
        distractors: [
          "Python prevents modifying it at runtime with an error",
          "It is automatically global across all files",
          "It stores only boolean values",
        ],
        explanation: `ALL_CAPS with underscores signals a constant by convention (PEP 8), though Python itself still allows reassignment.`,
        hint: `Think about PEP 8 naming conventions for constants.`,
        difficulty: "beginner",
      };
    },
  ],

  "lesson-02-03-python-data-types": [
    (s) => {
      const [ci, dn] = coords(s, 7, 25);
      const cases = [
        { lit: `${10 + dn}`, cls: "<class 'int'>", kind: "int" },
        { lit: `${1 + (dn % 9)}.${5 + (dn % 4)}`, cls: "<class 'float'>", kind: "float" },
        { lit: `"${10 + dn}"`, cls: "<class 'str'>", kind: "str" },
        { lit: dn % 2 === 0 ? "True" : "False", cls: "<class 'bool'>", kind: "bool" },
        { lit: `[1, ${2 + dn}]`, cls: "<class 'list'>", kind: "list" },
        { lit: `{"id": ${1 + dn}}`, cls: "<class 'dict'>", kind: "dict" },
        { lit: `(${1 + dn}, ${2 + dn})`, cls: "<class 'tuple'>", kind: "tuple" },
      ];
      const item = pickAt(cases, ci);
      const others = ["<class 'int'>", "<class 'float'>", "<class 'str'>", "<class 'bool'>", "<class 'list'>"].filter(
        (c) => c !== item.cls
      );
      return {
        conceptTag: "type() Inspection",
        type: "predict-output",
        question: `What does type() print for this literal?`,
        codeSnippet: `val = ${item.lit}\nprint(type(val))`,
        correct: item.cls,
        distractors: others.slice(0, 3),
        explanation: `${item.lit} is a Python ${item.kind}, so type(val) prints ${item.cls}.`,
        hint: `Check for quotes, decimal points, brackets, or capital True/False.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [dn, vi] = coords(s, 40, 3);
      const n = 10 + dn;
      const a = ["x", "a", "num"][vi];
      const b = ["y", "b", "txt"][vi];
      return {
        conceptTag: "Quoted Numbers Are Strings",
        type: "predict-output",
        question: `What is printed when a number is wrapped in quotes?`,
        codeSnippet: `${a} = "${n}"\n${b} = ${n}\nprint(type(${a}) == type(${b}))`,
        correct: "False",
        distractors: ["True", "str == int", "TypeError"],
        explanation: `"${n}" is a str while ${n} is an int, so their types are different and == evaluates to False.`,
        hint: `Quotes turn digits into text (str), not numbers (int).`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [di, df] = coords(s, 15, 6);
      const i = 2 + di;
      const f = `${1 + df}.5`;
      return {
        conceptTag: "int + float Promotion",
        type: "predict-output",
        question: `What data type results from adding an int and a float?`,
        codeSnippet: `res = ${i} + ${f}\nprint(type(res).__name__)`,
        correct: "float",
        distractors: ["int", "str", "number"],
        explanation: `Whenever an int and a float are combined with +, -, *, the result is promoted to float (${i + parseFloat(f)}).`,
        hint: `Python promotes mixed int/float math to float.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [dn, dm] = coords(s, 12, 15);
      const n = 2 + dn;
      const m = 10 + dm;
      return {
        conceptTag: "TypeError on str + int",
        type: "find-bug",
        question: `Why does adding a string and an integer fail?`,
        codeSnippet: `print("${m}" + ${n})`,
        correct: "TypeError: can only concatenate str (not 'int') to str",
        distractors: [`Prints ${m + n}`, `Prints ${m}${n}`, "SyntaxError"],
        explanation: `Python does not implicitly convert ${n} to a string when using + with "${m}". Use int("${m}") + ${n} or "${m}" + str(${n}).`,
        hint: `+ cannot mix str and int directly.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [dv, wi] = coords(s, 25, LANGS.length);
      const firstVal = 5 + dv;
      const word = pickAt(LANGS, wi);
      return {
        conceptTag: "Dynamic Typing",
        type: "predict-output",
        question: `What does dynamic typing allow on line 2?`,
        codeSnippet: `data = ${firstVal}\ndata = "${word}"\nprint(type(data).__name__)`,
        correct: "str",
        distractors: ["int", "TypeError", "SyntaxError"],
        explanation: `Python variables are dynamically typed—the same variable name can later point to a completely different data type like str.`,
        hint: `Check the last assignment to data.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const chars = ["A", "B", "x", "hi", "!", "*"];
      const [dn, ci] = coords(s, 7, chars.length);
      const n = 2 + dn;
      const ch = pickAt(chars, ci);
      return {
        conceptTag: "isinstance() Type Check",
        type: "predict-output",
        question: `What does isinstance() return here?`,
        codeSnippet: `val = "${ch}" * ${n}\nprint(isinstance(val, str))`,
        correct: "True",
        distractors: ["False", "str", "TypeError"],
        explanation: `"${ch}" * ${n} produces the string "${ch.repeat(n)}", so isinstance(val, str) is True.`,
        hint: `Multiplying a string by an integer produces a string.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [bi, vi] = coords(s, 2, VARS.length);
      const bStr = bi === 0 ? "True" : "False";
      const v = pickAt(VARS, vi);
      return {
        conceptTag: "Boolean vs String Literal",
        type: "predict-output",
        question: `What type is "${bStr}" when wrapped in quotes?`,
        codeSnippet: `${v} = "${bStr}"\nprint(type(${v}).__name__)`,
        correct: "str",
        distractors: ["bool", "NoneType", "SyntaxError"],
        explanation: `Because "${bStr}" has quotes around it, Python stores it as text (str), not a bool.`,
        hint: `Anything inside quotes is a str.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [dn, vi] = coords(s, 25, VARS.length);
      const num = 3 + dn;
      const v = pickAt(VARS, vi);
      return {
        conceptTag: "Pick Matching Literal",
        type: "code-fill",
        question: `Which value assigns a float (not an int or str) equal to ${num}?`,
        codeSnippet: `${v} = ____\nprint(type(${v}).__name__)  # float`,
        correct: `${num}.0`,
        distractors: [String(num), `"${num}.0"`, `bool(${num})`],
        explanation: `Adding a decimal point (${num}.0) creates a float literal in Python.`,
        hint: `Floats require a decimal point.`,
        difficulty: "beginner",
      };
    },
  ],

  "lesson-02-04-type-conversion": [
    (s) => {
      const [dw, df] = coords(s, 20, 4);
      const whole = 2 + dw;
      const frac = 6 + df; // .6, .7, .8, .9
      return {
        conceptTag: "int() Truncation",
        type: "predict-output",
        question: `Does int() round ${whole}.${frac} up, or truncate toward zero?`,
        codeSnippet: `print(int(${whole}.${frac}))`,
        correct: String(whole),
        distractors: [String(whole + 1), `${whole}.${frac}`, "ValueError"],
        explanation: `int() always truncates (drops) the decimal part without rounding, so int(${whole}.${frac}) returns ${whole}.`,
        hint: `int() chops off everything after the decimal point.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [da, db] = coords(s, 9, 5);
      const a = 1 + da;
      const b = 2 + db;
      return {
        conceptTag: "String Multiplication vs Int Multiplication",
        type: "predict-output",
        question: `Notice the quotes! What does str("${a}") * ${b} print before vs after int()?`,
        codeSnippet: `x = "${a}"\nprint(x * ${b}, int(x) * ${b})`,
        correct: `${String(a).repeat(b)} ${a * b}`,
        distractors: [`${a * b} ${a * b}`, `${String(a).repeat(b)} ${String(a).repeat(b)}`, "TypeError"],
        explanation: `x is a string, so "${a}" * ${b} repeats the text ("${String(a).repeat(b)}"), whereas int(x) * ${b} performs arithmetic (${a * b}).`,
        hint: `String * int repeats characters; int * int multiplies numbers.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [da, db] = coords(s, 14, 14);
      const a = 2 + da;
      const b = 3 + db;
      return {
        conceptTag: "Casting Strings to Int",
        type: "predict-output",
        question: `What is printed after converting both strings with int()?`,
        codeSnippet: `a = "${a}"\nb = "${b}"\nprint(int(a) + int(b))`,
        correct: String(a + b),
        distractors: [`${a}${b}`, `${a} + ${b}`, "TypeError"],
        explanation: `int("${a}") is ${a} and int("${b}") is ${b}, so adding them yields ${a + b}.`,
        hint: `Once cast to int, + performs numeric addition.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [ti, dn] = coords(s, 9, 10);
      const n = 1 + dn;
      const tests = [
        { expr: 'bool("")', ans: "False", exp: 'An empty string is falsy, so bool("") is False.' },
        { expr: 'bool("False")', ans: "True", exp: 'Any non-empty string (even "False" or "0") is truthy in Python!' },
        { expr: "bool(0)", ans: "False", exp: "Zero (0 and 0.0) is falsy in Python." },
        { expr: `bool(-${n})`, ans: "True", exp: "Any non-zero number—even a negative one—is truthy in Python." },
        { expr: 'bool("0")', ans: "True", exp: 'The string "0" has length 1 (non-empty), so bool("0") is True.' },
        { expr: "bool([])", ans: "False", exp: "An empty list [] is falsy in Python." },
        { expr: `bool([${n}])`, ans: "True", exp: "A non-empty list is truthy in Python." },
        { expr: "bool(None)", ans: "False", exp: "None is falsy in Python." },
        { expr: 'bool(" ")', ans: "True", exp: 'A space character makes the string length 1 (non-empty), so bool(" ") is True.' },
      ];
      const t = pickAt(tests, ti);
      return {
        conceptTag: "bool() Truthiness",
        type: "predict-output",
        question: `What does bool() return for this value?`,
        codeSnippet: `print(${t.expr})`,
        correct: t.ans,
        distractors: [t.ans === "True" ? "False" : "True", "None", "ValueError"],
        explanation: t.exp,
        hint: `Only 0, 0.0, None, False, and empty sequences/collections are falsy.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const badStrs = [
        '"3.14"', '"hello"', '"12px"', '"9.5"', '"ten"', '"1.0"',
        '"$5"', '"true"', '"5a"', '"2+2"', '""', '"7.25"',
      ];
      const [bi, vi] = coords(s, badStrs.length, VARS.length);
      const badStr = pickAt(badStrs, bi);
      const v = pickAt(VARS, vi);
      return {
        conceptTag: "ValueError on Invalid int()",
        type: "find-bug",
        question: `What happens when you pass ${badStr} directly to int()?`,
        codeSnippet: `${v} = int(${badStr})`,
        correct: "ValueError",
        distractors: ["Returns 0", "Truncates to an integer", "TypeError"],
        explanation: `int() only parses whole-number strings (like "42"). Decimal strings like "3.14", empty strings, or non-digits raise ValueError.`,
        hint: `int("3.14") fails in Python—you'd convert with float() first.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const labels = ["Level", "Points", "Rank", "Step", "Stage", "Score", "Batch"];
      const [li, dn] = coords(s, labels.length, 30);
      const label = pickAt(labels, li);
      const n = 1 + dn;
      return {
        conceptTag: "str() for Concatenation",
        type: "code-fill",
        question: `Fill the blank so Python outputs "${label}: ${n}" without a TypeError:`,
        codeSnippet: `num = ${n}\nprint("${label}: " + ____(num))`,
        correct: "str",
        distractors: ["int", "float", "bool"],
        explanation: `str(num) converts integer ${n} to "${n}", allowing + concatenation with "${label}: ".`,
        hint: `Which built-in converts an integer to text?`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [dn, vi] = coords(s, 30, 3);
      const n = 5 + dn;
      const fnName = vi === 0 ? `print(float("${n}"))` : vi === 1 ? `x = float("${n}")\nprint(x)` : `print(float(${n}))`;
      return {
        conceptTag: "float() Conversion",
        type: "predict-output",
        question: `What does float() output here?`,
        codeSnippet: fnName,
        correct: `${n}.0`,
        distractors: [String(n), `"${n}.0"`, "ValueError"],
        explanation: `float() converts whole values into floating-point numbers and prints ${n}.0.`,
        hint: `Floats print with a decimal point.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [dp, dq] = coords(s, 15, 4);
      const price = 10 + dp;
      const qty = 2 + dq;
      return {
        conceptTag: "input() Always Returns str",
        type: "find-bug",
        question: `Suppose user typed "${price}" at input(). Why does qty * raw_price print "${price}" repeated ${qty} times instead of ${price * qty}?`,
        codeSnippet: `raw_price = input("Price: ")  # "${price}"\nprint(raw_price * ${qty})`,
        correct: `input() returns a str, so you need int(raw_price) or float(raw_price)`,
        distractors: [
          `Multiplication always repeats numbers`,
          `input() returns a tuple`,
          `You must use ** instead of *`,
        ],
        explanation: `input() always returns a string! Convert it with int() or float() before doing math.`,
        hint: `What type does input() return?`,
        difficulty: "beginner",
      };
    },
  ],

  // --------------------------------------------------------------------------
  // MODULE 3: OPERATORS & BOOLEANS
  // --------------------------------------------------------------------------
  "lesson-03-01-comparison-operators": [
    (s) => {
      const [da, db, oi] = coords(s, 12, 12, 6);
      const a = 5 + da;
      const b = 5 + db;
      const ops = [
        { op: "==", res: a === b },
        { op: "!=", res: a !== b },
        { op: ">", res: a > b },
        { op: ">=", res: a >= b },
        { op: "<", res: a < b },
        { op: "<=", res: a <= b },
      ];
      const chosen = pickAt(ops, oi);
      return {
        conceptTag: "Numeric Comparisons",
        type: "predict-output",
        question: `What boolean does this comparison evaluate to?`,
        codeSnippet: `print(${a} ${chosen.op} ${b})`,
        correct: chosen.res ? "True" : "False",
        distractors: [chosen.res ? "False" : "True", String(a), "SyntaxError"],
        explanation: `Comparing ${a} ${chosen.op} ${b} yields ${chosen.res ? "True" : "False"}.`,
        hint: `Check the exact direction and whether equality (=) is included.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [dl, dx, dh] = coords(s, 8, 15, 6);
      const lo = 5 + dl;
      const x = 3 + dx;
      const hi = lo + 5 + dh;
      const ok = lo < x && x <= hi;
      return {
        conceptTag: "Chained Comparisons",
        type: "predict-output",
        question: `What does Python's chained comparison output?`,
        codeSnippet: `x = ${x}\nprint(${lo} < x <= ${hi})`,
        correct: ok ? "True" : "False",
        distractors: [ok ? "False" : "True", "TypeError", String(x)],
        explanation: `${lo} < ${x} <= ${hi} means (${lo} < ${x}) and (${x} <= ${hi}), which evaluates to ${ok ? "True" : "False"}.`,
        hint: `Both parts of the chain must hold simultaneously.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [dn, isStr] = coords(s, 30, 2);
      const n = 4 + dn;
      const right = isStr === 0 ? `"${n}"` : `${n}.0`;
      const ans = isStr === 0 ? "False" : "True";
      return {
        conceptTag: "Cross-Type Equality (==)",
        type: "predict-output",
        question: `What does == return when comparing ${n} and ${right}?`,
        codeSnippet: `print(${n} == ${right})`,
        correct: ans,
        distractors: [ans === "True" ? "False" : "True", "TypeError", "SyntaxError"],
        explanation: isStr === 0
          ? `An integer (${n}) and a string ("${n}") are different non-numeric types, so == returns False.`
          : `Numeric types int (${n}) and float (${n}.0) represent the same numerical value, so == returns True.`,
        hint: `Does Python treat int == float the same as int == str?`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const pairs: [string, string, boolean][] = [
        ["apple", "banana", true],
        ["mango", "grape", false],
        ["10", "2", true],
        ["B", "a", true],
        ["cat", "car", false],
        ["pear", "plum", true],
        ["9", "100", false],
      ];
      const [pi, vi] = coords(s, pairs.length, 3);
      const [w1, w2, res] = pickAt(pairs, pi);
      const expr = vi === 0 ? `"${w1}" < "${w2}"` : vi === 1 ? `"${w1}" <= "${w2}"` : `"${w1}" > "${w2}"`;
      const out = vi === 2 ? !res : res;
      return {
        conceptTag: "String Lexicographical Order",
        type: "predict-output",
        question: `What does comparing two strings print?`,
        codeSnippet: `print(${expr})`,
        correct: out ? "True" : "False",
        distractors: [out ? "False" : "True", "TypeError", "SyntaxError"],
        explanation: `Python compares strings character-by-character by Unicode/alphabetical order ("A"–"Z" come before "a"–"z", and "1" before "2").`,
        hint: `Compare the first differing character alphabetically (Unicode order).`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [dn, vi] = coords(s, 25, VARS.length);
      const n = 5 + dn;
      const v = pickAt(VARS, vi);
      return {
        conceptTag: "= vs == Bug",
        type: "find-bug",
        question: `Why does this comparison line cause a SyntaxError?`,
        codeSnippet: `${v} = ${n}\nif ${v} = ${n}:\n    print("match")`,
        correct: `Uses single = (assignment) instead of == (comparison)`,
        distractors: [`if cannot compare integers`, `Missing parentheses around ${v}`, `NameError`],
        explanation: `= assigns a value, while == tests equality. Inside an if condition, use if ${v} == ${n}:.`,
        hint: `Count the = signs inside the if condition.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [da, dm] = coords(s, 12, 4);
      const age = 12 + da;
      const minAge = 16 + dm * 2;
      return {
        conceptTag: "Choosing Boundary Operator",
        type: "code-fill",
        question: `Which operator ensures anyone aged ${minAge} or older passes (including ${minAge} itself)?`,
        codeSnippet: `age = ${age}\neligible = age ___ ${minAge}`,
        correct: ">=",
        distractors: [">", "==", "<="],
        explanation: `>= checks "greater than or equal to", so ${minAge} itself evaluates to True.`,
        hint: `Both > and == must pass at the boundary ${minAge}.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [da, db, dr] = coords(s, 8, 7, 4);
      const a = 3 + da;
      const b = 2 + db;
      const left = a * b;
      const right = a + b + dr;
      return {
        conceptTag: "Expression Comparison",
        type: "predict-output",
        question: `What boolean prints here?`,
        codeSnippet: `print(${a} * ${b} != ${right})`,
        correct: left !== right ? "True" : "False",
        distractors: [left !== right ? "False" : "True", String(left), "SyntaxError"],
        explanation: `${a} * ${b} is ${left}, and != asks if ${left} is NOT equal to ${right} -> ${left !== right ? "True" : "False"}.`,
        hint: `!= means "not equal to".`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [dn, mode] = coords(s, 15, 2);
      const n = 2 + dn;
      return {
        conceptTag: "Boolean as 1 and 0",
        type: "predict-output",
        question: `Since bool is a subclass of int in Python, what prints here?`,
        codeSnippet: mode === 0 ? `print((${n} > 1) == 1)` : `print((${n} < 0) == 0)`,
        correct: "True",
        distractors: ["False", "TypeError", mode === 0 ? "1" : "0"],
        explanation: `In Python True == 1 and False == 0, so the comparison evaluates to True.`,
        hint: `True has numeric value 1; False has numeric value 0.`,
        difficulty: "beginner",
      };
    },
  ],

  "lesson-03-02-logical-operators": [
    (s) => {
      const [da, db, oi] = coords(s, 11, 11, 2);
      const a = 4 + da;
      const b = 3 + db;
      const op = oi === 0 ? "and" : "or";
      const cond1 = a > 8;
      const cond2 = b < 9;
      const ans = op === "and" ? cond1 && cond2 : cond1 || cond2;
      return {
        conceptTag: "and / or Evaluation",
        type: "predict-output",
        question: `What boolean is printed?`,
        codeSnippet: `a, b = ${a}, ${b}\nprint(a > 8 ${op} b < 9)`,
        correct: ans ? "True" : "False",
        distractors: [ans ? "False" : "True", String(a), "SyntaxError"],
        explanation: `a > 8 is ${cond1 ? "True" : "False"} and b < 9 is ${cond2 ? "True" : "False"}. Combining them with ${op} gives ${ans ? "True" : "False"}.`,
        hint: `Evaluate left comparison, right comparison, then apply ${op}.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const combos = [
        { expr: "True or False and False", ans: "True", why: "and has higher precedence than or: True or (False and False) -> True." },
        { expr: "False and True or True", ans: "True", why: "(False and True) is False, then False or True -> True." },
        { expr: "not True and False", ans: "False", why: "not runs first: (not True) is False, then False and False -> False." },
        { expr: "not False or False", ans: "True", why: "(not False) is True, then True or False -> True." },
        { expr: "(True or False) and False", ans: "False", why: "Parentheses evaluate first: True and False -> False." },
        { expr: "not (True and False)", ans: "True", why: "Inside parens is False; not False -> True." },
        { expr: "False or not True", ans: "False", why: "not True is False; False or False -> False." },
        { expr: "True and not False", ans: "True", why: "not False is True; True and True -> True." },
      ];
      const names = ["flag", "ok", "res", "check", "allow"];
      const [ci, ni] = coords(s, combos.length, names.length);
      const item = pickAt(combos, ci);
      const v = pickAt(names, ni);
      return {
        conceptTag: "Precedence: not > and > or",
        type: "predict-output",
        question: `Considering logical operator precedence, what prints?`,
        codeSnippet: `${v} = ${item.expr}\nprint(${v})`,
        correct: item.ans,
        distractors: [item.ans === "True" ? "False" : "True", "None", "SyntaxError"],
        explanation: item.why,
        hint: `Precedence order is: not -> and -> or.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const fallbacks = ["Guest", "Anon", "Player1", "Default", "Visitor"];
      const [fi, ni, empty] = coords(s, fallbacks.length, NAMES.length, 2);
      const fallback = pickAt(fallbacks, fi);
      const uname = pickAt(NAMES, ni);
      const userLit = empty === 0 ? `""` : `"${uname}"`;
      const ans = empty === 0 ? fallback : uname;
      return {
        conceptTag: "Short-Circuit or Fallback",
        type: "predict-output",
        question: `What value does Python's short-circuit "or" expression return?`,
        codeSnippet: `name = ${userLit}\nprint(name or "${fallback}")`,
        correct: ans,
        distractors: ["True", "False", ans === fallback ? "None" : fallback],
        explanation: `"or" returns the first truthy value itself (not necessarily a bool). Since ${userLit} is ${empty === 0 ? "falsy" : "truthy"}, Python prints ${ans}.`,
        hint: `In Python, A or B returns A if A is truthy, otherwise B.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [dn, dm] = coords(s, 14, 15);
      const n = 2 + dn;
      const m = 20 + dm;
      return {
        conceptTag: "Short-Circuit and",
        type: "predict-output",
        question: `What does ${n} and ${m} return in Python?`,
        codeSnippet: `print(${n} and ${m})`,
        correct: String(m),
        distractors: ["True", String(n), "False"],
        explanation: `Both ${n} and ${m} are truthy non-zero numbers. "and" returns the last evaluated operand, which is ${m}.`,
        hint: `A and B returns A if A is falsy, otherwise B.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [dv1, dv2] = coords(s, 8, 6);
      const v1 = 1 + dv1;
      const v2 = v1 + 2 + dv2;
      const actual = v2 + 5;
      return {
        conceptTag: "x == a or b Bug",
        type: "find-bug",
        question: `Why does "if choice == ${v1} or ${v2}:" ALWAYS run even when choice is ${actual}?`,
        codeSnippet: `choice = ${actual}\nif choice == ${v1} or ${v2}:\n    print("Matched")`,
        correct: `Python reads it as (choice == ${v1}) or (${v2}), and non-zero ${v2} is always truthy`,
        distractors: [
          `or cannot be used inside an if condition`,
          `${actual} automatically rounds down to ${v2}`,
          `SyntaxError`,
        ],
        explanation: `Each side of "or" must be a full comparison: write if choice == ${v1} or choice == ${v2}: (or choice in (${v1}, ${v2})).`,
        hint: `How does Python evaluate "or ${v2}" on its own?`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [da, pi] = coords(s, 10, 2);
      const age = 14 + da;
      const hasPass = pi === 0 ? "True" : "False";
      const ok = age >= 18 && hasPass === "True";
      return {
        conceptTag: "Multi-Condition Guard",
        type: "code-fill",
        question: `Which operator ensures BOTH age >= 18 AND has_pass must be True?`,
        codeSnippet: `age = ${age}\nhas_pass = ${hasPass}\ncan_enter = (age >= 18) ___ has_pass`,
        correct: "and",
        distractors: ["or", "not", "&=="],
        explanation: `Use "and" when every condition must be True (${ok ? "True" : "False"} here).`,
        hint: `Pick the operator requiring both sides to be True.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const flags = ["is_banned", "is_locked", "is_muted", "is_admin", "is_ready"];
      const [bi, fi] = coords(s, 2, flags.length);
      const banned = bi === 0 ? "True" : "False";
      const f = pickAt(flags, fi);
      return {
        conceptTag: "Logical Negation (not)",
        type: "predict-output",
        question: `What does the not operator print?`,
        codeSnippet: `${f} = ${banned}\nprint(not ${f})`,
        correct: banned === "True" ? "False" : "True",
        distractors: [banned, "None", "SyntaxError"],
        explanation: `not flips a boolean value: not ${banned} becomes ${banned === "True" ? "False" : "True"}.`,
        hint: `not reverses True <-> False.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [dx, dy, dz] = coords(s, 10, 10, 2);
      const x = 1 + dx;
      const y = 5 + dy;
      const thresh = 6 + dz * 4;
      const res = x > 5 || (y > thresh && x < y);
      return {
        conceptTag: "Compound Condition Trace",
        type: "predict-output",
        question: `What does this compound boolean expression print?`,
        codeSnippet: `x, y = ${x}, ${y}\nprint(x > 5 or (y > ${thresh} and x < y))`,
        correct: res ? "True" : "False",
        distractors: [res ? "False" : "True", String(x), String(y)],
        explanation: `x > 5 is ${x > 5}; inside parens y > ${thresh} and x < y is ${y > thresh && x < y}. With or, result is ${res ? "True" : "False"}.`,
        hint: `Evaluate parentheses first, then or.`,
        difficulty: "intermediate",
      };
    },
  ],

  "lesson-03-03-fstrings": [
    (s) => {
      const [ni, da] = coords(s, NAMES.length, 25);
      const name = pickAt(NAMES, ni);
      const age = 14 + da;
      return {
        conceptTag: "Basic F-String Interpolation",
        type: "predict-output",
        question: `What does this f-string print?`,
        codeSnippet: `name = "${name}"\nage = ${age}\nprint(f"{name} is {age}")`,
        correct: `${name} is ${age}`,
        distractors: [`{name} is {age}`, `f"${name} is ${age}"`, "SyntaxError"],
        explanation: `With the f prefix before quotes, {name} and {age} are replaced by their variable values.`,
        hint: `Curly braces inside f"..." evaluate expressions.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [dp, dq, ii] = coords(s, 10, 6, ITEMS.length);
      const price = 3 + dp;
      const qty = 2 + dq;
      const item = pickAt(ITEMS, ii);
      return {
        conceptTag: "Expressions Inside Braces",
        type: "predict-output",
        question: `Can you run math right inside an f-string? What prints?`,
        codeSnippet: `price = ${price}\nqty = ${qty}\nprint(f"${item}: {price * qty}")`,
        correct: `${item}: ${price * qty}`,
        distractors: [`${item}: {price * qty}`, `${item}: price * qty`, "SyntaxError"],
        explanation: `Any valid Python expression inside {} is evaluated at runtime: ${price} * ${qty} = ${price * qty}.`,
        hint: `Evaluate price * qty inside {}.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [dw, df] = coords(s, 15, 6);
      const val = (2 + dw) + 0.126 + df * 0.11;
      const formatted = val.toFixed(2);
      return {
        conceptTag: "Float Precision (:.2f)",
        type: "predict-output",
        question: `What does the format specifier :.2f produce?`,
        codeSnippet: `cost = ${val.toFixed(4)}\nprint(f"Total: {cost:.2f}")`,
        correct: `Total: ${formatted}`,
        distractors: [`Total: ${val.toFixed(4)}`, `Total: ${Math.round(val)}`, `Total: ${formatted}f`],
        explanation: `:.2f formats a floating-point number to exactly 2 decimal places.`,
        hint: `.2f means 2 digits after the decimal point.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [vi, dv] = coords(s, VARS.length, 30);
      const v = pickAt(VARS, vi);
      const val = 10 + dv;
      return {
        conceptTag: "Missing f Prefix Bug",
        type: "find-bug",
        question: `Why does this print literally "{${v}}" instead of "${val}"?`,
        codeSnippet: `${v} = ${val}\nprint("{${v}}")`,
        correct: `Missing the f prefix before the opening quote`,
        distractors: [
          `${v} must be converted with str() first`,
          `F-strings only work with single quotes`,
          `Missing .format() brackets`,
        ],
        explanation: `Without the leading f (as in f"{${v}}"), Python treats "{${v}}" as an ordinary plain string.`,
        hint: `Look right before the opening quote of print("...").`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [fi, mi] = coords(s, FRUITS.length, 2);
      const word = pickAt(FRUITS, fi);
      const out = mi === 0 ? word.toUpperCase() : String(word.length);
      const expr = mi === 0 ? `fruit.upper()` : `len(fruit)`;
      return {
        conceptTag: "Methods Inside F-Strings",
        type: "predict-output",
        question: `What prints when calling a method/function inside {}?`,
        codeSnippet: `fruit = "${word}"\nprint(f"Item: {${expr}}")`,
        correct: `Item: ${out}`,
        distractors: [`Item: ${word}`, `Item: {${expr}}`, "SyntaxError"],
        explanation: `Expressions like ${expr} run inside f-string braces, producing "Item: ${out}".`,
        hint: `Evaluate ${expr} first.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [dn, wi] = coords(s, 45, 2);
      const n = 3 + dn;
      const prefix = wi === 0 ? "#" : "ID-";
      return {
        conceptTag: "Zero-Padded Width (:03d)",
        type: "predict-output",
        question: `What does :03d format ${n} as?`,
        codeSnippet: `num = ${n}\nprint(f"${prefix}{num:03d}")`,
        correct: `${prefix}${String(n).padStart(3, "0")}`,
        distractors: [`${prefix}${n}000`, `${prefix}${n}`, `${prefix}03d`],
        explanation: `:03d pads an integer with leading zeros to width 3, producing ${prefix}${String(n).padStart(3, "0")}.`,
        hint: `03d = pad with zeros to at least 3 digits.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [dx, vi] = coords(s, 30, VARS.length);
      const x = 5 + dx;
      const v = pickAt(["x", "n", "k", "val", "num"], vi);
      return {
        conceptTag: "Escaping Literal Braces",
        type: "predict-output",
        question: `How do doubled braces {{ }} behave inside an f-string?`,
        codeSnippet: `${v} = ${x}\nprint(f"{{${v}}} = {${v}}")`,
        correct: `{${v}} = ${x}`,
        distractors: [`${x} = ${x}`, `{{${v}}} = ${x}`, "SyntaxError"],
        explanation: `Doubled braces {{ and }} escape literal curly brackets inside an f-string, while single {${v}} interpolates ${x}.`,
        hint: `Double braces output a single literal brace.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [ni, dp] = coords(s, NAMES.length, 40);
      const name = pickAt(NAMES, ni);
      const pts = 100 + dp;
      return {
        conceptTag: "Building an F-String",
        type: "code-fill",
        question: `Complete the line to output "${name}: ${pts} pts":`,
        codeSnippet: `name, pts = "${name}", ${pts}\nprint(____)`,
        correct: `f"{name}: {pts} pts"`,
        distractors: [`"{name}: {pts} pts"`, `f"name: pts pts"`, `"f{name}: {pts} pts"`],
        explanation: `An f-string starts with f right outside the quote and wraps variable names in { }.`,
        hint: `f goes immediately before the opening quote.`,
        difficulty: "beginner",
      };
    },
  ],

  // --------------------------------------------------------------------------
  // MODULE 4: CONDITIONS & DECISIONS
  // --------------------------------------------------------------------------
  "lesson-04-01-the-if-statement": [
    (s) => {
      const [dx, dt, wi] = coords(s, 18, 6, 4);
      const x = 5 + dx;
      const thresh = 12 + dt;
      const inside = pickAt(["inside", "bonus", "active", "high"], wi);
      const after = pickAt(["done", "end", "next", "always"], wi);
      const taken = x > thresh;
      return {
        conceptTag: "Indentation Controls Scope",
        type: "predict-output",
        question: `Notice the indentation on the last line! What does Python print?`,
        codeSnippet: `x = ${x}\nif x > ${thresh}:\n    print("${inside}")\nprint("${after}")`,
        correct: taken ? `${inside}\\n${after}` : after,
        distractors: taken ? [inside, after, "Nothing"] : [`${inside}\\n${after}`, inside, "Nothing"],
        explanation: `Because print("${after}") is NOT indented, it sits outside the if block and always runs. print("${inside}") only runs when ${x} > ${thresh} (${taken}).`,
        hint: `Only indented lines belong to the if block.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [da, db, ds] = coords(s, 12, 12, 4);
      const a = 4 + da;
      const b = 10 + db;
      const step1 = 2 + ds;
      const step2 = 3 + (ds % 3);
      let score = a;
      if (a > 8) score += step1;
      if (b < 20) score += step2;
      return {
        conceptTag: "Multiple Independent if Statements",
        type: "predict-output",
        question: `Unlike elif, two separate if statements are both tested. What prints?`,
        codeSnippet: `score = ${a}\nbonus = ${b}\nif score > 8:\n    score += ${step1}\nif bonus < 20:\n    score += ${step2}\nprint(score)`,
        correct: String(score),
        distractors: [String(a + step1 + step2), String(a), String(a + step1)].filter((x, i, arr) => arr.indexOf(x) === i),
        explanation: `Both if checks run independently: score > 8 is ${a > 8}, bonus < 20 is ${b < 20}, giving ${score}.`,
        hint: `Evaluate each independent if statement in order.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [dn, ii] = coords(s, 25, ITEMS.length);
      const n = 10 + dn;
      const word = pickAt(ITEMS, ii);
      return {
        conceptTag: "Missing Colon SyntaxError",
        type: "find-bug",
        question: `Why does this if statement fail with SyntaxError?`,
        codeSnippet: `x = ${n}\nif x > 5\n    print("${word}")`,
        correct: `Missing colon (:) at the end of the if header`,
        distractors: [`if requires parentheses around x > 5`, `Missing else branch`, `IndentationError`],
        explanation: `Every if statement header in Python must end with a colon (:) before its indented body.`,
        hint: `Look at the end of line 2.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [vi, wi, dn] = coords(s, 6, 4, 8);
      const vals = [`""`, `0`, `[]`, `"hi"`, `[1]`, `${1 + dn}`];
      const val = pickAt(vals, vi);
      const truthy = val !== `""` && val !== "0" && val !== "[]";
      const okWord = pickAt(["ready", "present", "filled", "on"], wi);
      return {
        conceptTag: "Truthy/Falsy in if",
        type: "predict-output",
        question: `What does this truthy check output?`,
        codeSnippet: `data = ${val}\nout = "empty"\nif data:\n    out = "${okWord}"\nprint(out)`,
        correct: truthy ? okWord : "empty",
        distractors: [truthy ? "empty" : okWord, "True", "TypeError"],
        explanation: `${val} is ${truthy ? "truthy, so out becomes " + okWord : "falsy, so the if block is skipped and out stays empty"}.`,
        hint: `Empty strings, empty lists, and 0 are falsy in Python.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [da, db] = coords(s, 12, 10);
      const a = 5 + da;
      const b = 2 + db;
      const both = a >= 8 && b >= 4;
      const ans = a >= 8 ? (both ? "inner" : "outer") : "start";
      return {
        conceptTag: "Nested if Statement",
        type: "predict-output",
        question: `Trace this nested if statement:`,
        codeSnippet: `a, b = ${a}, ${b}\nmsg = "start"\nif a >= 8:\n    msg = "outer"\n    if b >= 4:\n        msg = "inner"\nprint(msg)`,
        correct: ans,
        distractors: ["start", "outer", "inner", "None"].filter((w) => w !== ans),
        explanation: `Outer check a >= 8 is ${a >= 8}. ${a >= 8 ? `Inside, b >= 4 is ${b >= 4}, setting msg to "${both ? "inner" : "outer"}".` : `So the entire block is skipped and msg stays "start".`}`,
        hint: `The inner if only executes when the outer if condition is True.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [dn, wi] = coords(s, 20, 4);
      const n = 3 + dn;
      const msg = pickAt(["positive", "valid", "above", "ok"], wi);
      return {
        conceptTag: "Expected Indented Block",
        type: "find-bug",
        question: `What error occurs when nothing is indented under an if statement?`,
        codeSnippet: `x = ${n}\nif x > 0:\nprint("${msg}")`,
        correct: "IndentationError: expected an indented block",
        distractors: [`Prints ${msg}`, `NameError`, `Skips print silently`],
        explanation: `After "if ...:", Python requires at least one indented statement inside the block.`,
        hint: `Look at the indentation of line 3.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [dt, cutoff] = coords(s, 15, 3);
      const temp = 25 + dt;
      const limit = 28 + cutoff * 2;
      return {
        conceptTag: "Complete if Header",
        type: "code-fill",
        question: `Complete the if statement syntax cleanly:`,
        codeSnippet: `temp = ${temp}\nif temp > ${limit}____\n    print("Hot")`,
        correct: ":",
        distractors: [" {", ";", " then"],
        explanation: `Python uses a colon : to begin an indented block—not braces { } or "then".`,
        hint: `Which punctuation mark ends every Python if header?`,
        difficulty: "beginner",
      };
    },
  ],

  "lesson-04-02-else-and-elif": [
    (s) => {
      const [ds, band] = coords(s, 30, 3);
      const score = 45 + ds * 2;
      const cA = 90 - band * 2;
      const cB = 80 - band * 2;
      const cC = 70 - band * 2;
      const grade = score >= cA ? "A" : score >= cB ? "B" : score >= cC ? "C" : "Retry";
      return {
        conceptTag: "if / elif / else Chain",
        type: "predict-output",
        question: `Which branch runs for score = ${score}?`,
        codeSnippet: `score = ${score}\nif score >= ${cA}:\n    print("A")\nelif score >= ${cB}:\n    print("B")\nelif score >= ${cC}:\n    print("C")\nelse:\n    print("Retry")`,
        correct: grade,
        distractors: ["A", "B", "C", "Retry"].filter((g) => g !== grade),
        explanation: `Python tests conditions top to bottom and runs ONLY the first branch that matches (${score} -> "${grade}").`,
        hint: `Stop at the very first True condition.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [ds, dc] = coords(s, 16, 4);
      const score = 85 + ds;
      const lowCut = 55 + dc * 5;
      return {
        conceptTag: "Branch Ordering Bug",
        type: "predict-output",
        question: `Watch the condition order! What does this buggy grading chain actually print?`,
        codeSnippet: `score = ${score}\nif score >= ${lowCut}:\n    print("Pass")\nelif score >= 85:\n    print("Honors")\nelse:\n    print("Fail")`,
        correct: "Pass",
        distractors: ["Honors", "Pass\\nHonors", "Fail"],
        explanation: `Even though ${score} >= 85 is true, Python hits "if score >= ${lowCut}:" FIRST and immediately skips the rest of the elif/else chain.`,
        hint: `elif only runs if ALL earlier conditions were False.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [dn, ti] = coords(s, 30, 2);
      const n = -15 + dn;
      const cutoff = ti === 0 ? 0 : 10;
      const expected = n > cutoff ? "high" : n === cutoff ? "exact" : "low";
      return {
        conceptTag: "Three-Way Decision",
        type: "predict-output",
        question: `What does this three-way check print when n = ${n}?`,
        codeSnippet: `n = ${n}\nif n > ${cutoff}:\n    print("high")\nelif n == ${cutoff}:\n    print("exact")\nelse:\n    print("low")`,
        correct: expected,
        distractors: ["high", "exact", "low", "None"].filter((x) => x !== expected),
        explanation: `For n = ${n}, Python evaluates each branch in order and prints "${expected}".`,
        hint: `Check > ${cutoff}, then == ${cutoff}, otherwise else.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [dv, mode] = coords(s, 25, 2);
      const v = 5 + dv;
      const bugType = mode === 0 ? `else x <= 5:` : `elseif x == 5:`;
      return {
        conceptTag: "else / elif Syntax Errors",
        type: "find-bug",
        question: `Why does this conditional fail to run?`,
        codeSnippet: `x = ${v}\nif x > 5:\n    print("big")\n${bugType}\n    print("small")`,
        correct:
          mode === 0
            ? `else cannot take a condition (use elif x <= 5: or just else:)`
            : `Python uses elif, not elseif`,
        distractors: [`Missing break inside if`, `Cannot print inside else`, `NameError`],
        explanation:
          mode === 0
            ? `else is a catch-all fallback and never accepts a condition. Use elif for extra conditions.`
            : `Python's keyword is spelled elif (short for else if), not elseif.`,
        hint: `Inspect line 4 carefully.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [dq, dc] = coords(s, 14, 4);
      const qty = 1 + dq;
      const cutoff = 4 + dc * 2;
      const ans = qty >= cutoff ? "bulk" : "single";
      return {
        conceptTag: "Conditional (Ternary) Expression",
        type: "predict-output",
        question: `What does this single-line if/else expression print?`,
        codeSnippet: `qty = ${qty}\ntier = "bulk" if qty >= ${cutoff} else "single"\nprint(tier)`,
        correct: ans,
        distractors: [ans === "bulk" ? "single" : "bulk", "True", "SyntaxError"],
        explanation: `Python's inline conditional expression returns "bulk" when qty >= ${cutoff} (${qty >= cutoff}), otherwise "single".`,
        hint: `A if condition else B.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [dx, dc] = coords(s, 16, 4);
      const x = -2 + dx;
      const thresh = dc * 2;
      let out = "";
      if (x > thresh) out += "A";
      if (x % 2 === 0) out += "B";
      else out += "C";
      return {
        conceptTag: "if + if vs if + elif",
        type: "predict-output",
        question: `Careful: what prints when two independent if/else blocks exist?`,
        codeSnippet: `x = ${x}\nout = ""\nif x > ${thresh}:\n    out += "A"\nif x % 2 == 0:\n    out += "B"\nelse:\n    out += "C"\nprint(out)`,
        correct: out,
        distractors: ["A", "AB", "AC", "B", "C"].filter((w) => w !== out),
        explanation: `The first if checks x > ${thresh} independently, then the second if/else runs and appends "${x % 2 === 0 ? "B" : "C"}", yielding "${out}".`,
        hint: `The second if is NOT an elif!`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [dl, vi] = coords(s, 10, 3);
      const lvl = 1 + dl;
      const v = ["lvl", "tier", "stage"][vi];
      return {
        conceptTag: "elif Keyword",
        type: "code-fill",
        question: `Fill in the Python keyword for a second condition before else:`,
        codeSnippet: `${v} = ${lvl}\nif ${v} == 1:\n    print("Start")\n____ ${v} == 2:\n    print("Mid")\nelse:\n    print("Pro")`,
        correct: "elif",
        distractors: ["elseif", "else if", "otherwise"],
        explanation: `Python combines "else if" into a single keyword: elif.`,
        hint: `Four-letter Python keyword.`,
        difficulty: "beginner",
      };
    },
  ],

  // --------------------------------------------------------------------------
  // MODULE 5: LOOPS
  // --------------------------------------------------------------------------
  "lesson-05-01-while-loops": [
    (s) => {
      const [dStart, dStep, dRounds] = coords(s, 6, 3, 5);
      const start = dStart;
      const step = 1 + dStep;
      const limit = start + step * (2 + dRounds);
      let i = start;
      while (i < limit) i += step;
      return {
        conceptTag: "while Loop Trace",
        type: "predict-output",
        question: `What does this while loop print on the final line?`,
        codeSnippet: `i = ${start}\nwhile i < ${limit}:\n    i += ${step}\nprint(i)`,
        correct: String(i),
        distractors: [String(i - step), String(limit - 1), String(limit + step)],
        explanation: `i steps by ${step} from ${start} until i < ${limit} becomes False at i = ${i}, which is printed after the loop exits.`,
        hint: `The loop stops only once i >= ${limit}.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [dStart, dStep, vi] = coords(s, 10, 3, 2);
      const start = 3 + dStart;
      const step = 1 + dStep;
      const v = vi === 0 ? "n" : "k";
      let n = start;
      let count = 0;
      while (n > 0) {
        count++;
        n -= step;
      }
      return {
        conceptTag: "while Countdown Iterations",
        type: "predict-output",
        question: `How many times does the loop body execute?`,
        codeSnippet: `${v} = ${start}\ncount = 0\nwhile ${v} > 0:\n    count += 1\n    ${v} -= ${step}\nprint(count)`,
        correct: String(count),
        distractors: [String(count + 1), String(Math.max(0, count - 1)), String(start)],
        explanation: `Starting at ${start} and subtracting ${step} each round while ${v} > 0 runs the body ${count} time(s).`,
        hint: `Track ${v} after each iteration until ${v} <= 0.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [dStart, dSpan, strict] = coords(s, 6, 5, 2);
      const start = 1 + dStart;
      const end = start + 2 + dSpan;
      let total = 0;
      let i = start;
      while (strict === 0 ? i <= end : i < end) {
        total += i;
        i += 1;
      }
      const op = strict === 0 ? "<=" : "<";
      return {
        conceptTag: "while Accumulator",
        type: "predict-output",
        question: `What total sum does this while loop accumulate?`,
        codeSnippet: `total = 0\ni = ${start}\nwhile i ${op} ${end}:\n    total += i\n    i += 1\nprint(total)`,
        correct: String(total),
        distractors: [String(strict === 0 ? total - end : total + end), String(total + 1), String(end)],
        explanation: `Evaluating i ${op} ${end} accumulates ${total}.`,
        hint: `${op} ${strict === 0 ? "includes" : "excludes"} ${end}.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [dx, dGap] = coords(s, 15, 6);
      const x0 = 5 + dx;
      const gap = 3 + dGap;
      return {
        conceptTag: "Zero-Iteration while Loop",
        type: "predict-output",
        question: `What does this while loop print when the condition starts False?`,
        codeSnippet: `x = ${x0}\nwhile x > ${x0 + gap}:\n    x += 5\nprint(x)`,
        correct: String(x0),
        distractors: [String(x0 + 5), String(x0 + gap), "Infinite loop"],
        explanation: `Since ${x0} > ${x0 + gap} is immediately False, the loop body runs 0 times and print(x) outputs ${x0}.`,
        hint: `while checks its condition before entering the body.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [dStart, dInc] = coords(s, 12, 3);
      const start = 1 + dStart;
      const inc = 1 + dInc;
      return {
        conceptTag: "Infinite Loop Bug",
        type: "find-bug",
        question: `Why does this while loop run forever (infinite loop)?`,
        codeSnippet: `n = ${start}\nwhile n > 0:\n    print(n)\n    n += ${inc}`,
        correct: `n increases instead of decreasing, so n > 0 stays True forever`,
        distractors: [`while requires an else clause`, `print(n) resets n`, `SyntaxError`],
        explanation: `Starting at ${start} and running n += ${inc} moves n further above 0, so n > 0 never turns False. Use n -= ${inc} instead.`,
        hint: `Watch which direction n moves relative to > 0.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [dt, vi] = coords(s, 15, 2);
      const target = 3 + dt;
      const v = vi === 0 ? "i" : "step";
      return {
        conceptTag: "while Loop Condition Fill",
        type: "code-fill",
        question: `Which condition makes the loop print 1 through ${target} inclusive?`,
        codeSnippet: `${v} = 1\nwhile ____:\n    print(${v})\n    ${v} += 1`,
        correct: `${v} <= ${target}`,
        distractors: [`${v} < ${target}`, `${v} == ${target}`, `${v} > ${target}`],
        explanation: `${v} <= ${target} runs for 1, 2, ..., ${target} and stops when ${v} reaches ${target + 1}.`,
        hint: `Remember to include ${target} itself.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [dInit, dLim] = coords(s, 5, 5);
      const init = 1 + dInit;
      const limit = 10 + dLim * 4;
      let x = init;
      while (x < limit) x *= 2;
      return {
        conceptTag: "Doubling while Loop",
        type: "predict-output",
        question: `What value of x exits the doubling loop?`,
        codeSnippet: `x = ${init}\nwhile x < ${limit}:\n    x *= 2\nprint(x)`,
        correct: String(x),
        distractors: [String(Math.floor(x / 2)), String(limit), String(init)],
        explanation: `x doubles until it is no longer < ${limit}, stopping at ${x}.`,
        hint: `Trace each multiplication by 2 until x >= ${limit}.`,
        difficulty: "intermediate",
      };
    },
  ],

  "lesson-05-02-for-loops-and-range": [
    (s) => {
      const [dStop, mode] = coords(s, 7, 3);
      const stop = 3 + dStop;
      const items = Array.from({ length: stop }, (_, i) => i);
      if (mode === 0) {
        return {
          conceptTag: "range(stop)",
          type: "predict-output",
          question: `What list of numbers does range(${stop}) produce?`,
          codeSnippet: `print(list(range(${stop})))`,
          correct: `[${items.join(", ")}]`,
          distractors: [
            `[${Array.from({ length: stop }, (_, i) => i + 1).join(", ")}]`,
            `[${[...items, stop].join(", ")}]`,
            `[${items.slice(1).join(", ")}]`,
          ],
          explanation: `range(${stop}) starts at 0 and stops BEFORE ${stop}, producing ${items.length} numbers: 0 through ${stop - 1}.`,
          hint: `range(n) starts at 0 and excludes n.`,
          difficulty: "beginner",
        };
      }
      return {
        conceptTag: "range(stop) Iteration Count",
        type: "predict-output",
        question: `What is the sum of numbers produced by range(${stop})?`,
        codeSnippet: `total = 0\nfor i in range(${stop}):\n    total += i\nprint(total)`,
        correct: String(items.reduce((a, b) => a + b, 0)),
        distractors: [String(items.reduce((a, b) => a + b, 0) + stop), String(stop), String(stop - 1)],
        explanation: `range(${stop}) sums 0 through ${stop - 1}, giving ${items.reduce((a, b) => a + b, 0)}.`,
        hint: `Stop value ${stop} is excluded.`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [dStart, dSpan] = coords(s, 7, 5);
      const start = 1 + dStart;
      const stop = start + 3 + dSpan;
      const vals: number[] = [];
      for (let i = start; i < stop; i++) vals.push(i);
      const sum = vals.reduce((a, b) => a + b, 0);
      return {
        conceptTag: "range(start, stop) Sum",
        type: "predict-output",
        question: `What total does looping over range(${start}, ${stop}) produce?`,
        codeSnippet: `total = 0\nfor i in range(${start}, ${stop}):\n    total += i\nprint(total)`,
        correct: String(sum),
        distractors: [String(sum + stop), String(sum - start), String(stop)],
        explanation: `range(${start}, ${stop}) visits ${vals.join(", ")}, whose sum is ${sum}.`,
        hint: `The stop value ${stop} is excluded!`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [dStart, dStep, dCount] = coords(s, 5, 3, 3);
      const start = 1 + dStart;
      const step = 2 + dStep;
      const count = 3 + dCount;
      const stop = start + step * count - 1;
      const vals: number[] = [];
      for (let i = start; i < stop; i += step) vals.push(i);
      return {
        conceptTag: "range(start, stop, step)",
        type: "predict-output",
        question: `What sequence does this stepped range() print?`,
        codeSnippet: `print(list(range(${start}, ${stop}, ${step})))`,
        correct: `[${vals.join(", ")}]`,
        distractors: [
          `[${[...vals, vals[vals.length - 1] + step].join(", ")}]`,
          `[${vals.slice(0, -1).join(", ")}]`,
          `[]`,
        ],
        explanation: `Starting at ${start} and jumping by +${step} while strictly less than ${stop} gives [${vals.join(", ")}].`,
        hint: `Add ${step} each time without reaching or passing ${stop}.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [dHi, dStep] = coords(s, 8, 2);
      const step = 2 + dStep;
      const hi = 6 + dHi;
      const lo = hi - step * 3;
      const vals: number[] = [];
      for (let i = hi; i > lo; i -= step) vals.push(i);
      return {
        conceptTag: "Negative Step Countdown",
        type: "predict-output",
        question: `What does a negative step in range() produce?`,
        codeSnippet: `print(list(range(${hi}, ${lo}, -${step})))`,
        correct: `[${vals.join(", ")}]`,
        distractors: [`[${[...vals, lo].join(", ")}]`, `[]`, "ValueError"],
        explanation: `With step -${step}, range counts down from ${hi} while strictly greater than ${lo}: [${vals.join(", ")}].`,
        hint: `Stop (${lo}) is still excluded when counting down.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [dGap, dLo] = coords(s, 8, 5);
      const lo = 1 + dLo;
      const hi = lo + 2 + dGap;
      return {
        conceptTag: "Empty Range",
        type: "predict-output",
        question: `How many iterations happen when start > stop with default step +1?`,
        codeSnippet: `count = 0\nfor i in range(${hi}, ${lo}):\n    count += 1\nprint(count)`,
        correct: "0",
        distractors: [String(hi - lo), "1", "ValueError"],
        explanation: `Since ${hi} >= ${lo} and the step is positive (+1), range(${hi}, ${lo}) is empty and runs 0 times.`,
        hint: `To count down, you must explicitly pass a negative step like -1.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const words = [
        "python", "cobalt", "matrix", "vector", "kernel", "cipher", "binary",
        "module", "stream", "parcel", "buffer", "lambda", "string", "script",
      ];
      const [wi, idx] = coords(s, words.length, 4);
      const word = pickAt(words, wi);
      const target = word[idx];
      let hits = 0;
      for (const ch of word) if (ch === target) hits++;
      return {
        conceptTag: "Iterating Over Strings",
        type: "predict-output",
        question: `What does looping over characters in "${word}" print?`,
        codeSnippet: `out = ""\nfor ch in "${word}":\n    if ch != "${target}":\n        out += ch\nprint(out)`,
        correct: word.split("").filter((c) => c !== target).join(""),
        distractors: [word, target.repeat(hits), String(word.length)],
        explanation: `The loop inspects every character of "${word}" and keeps each one except "${target}".`,
        hint: `Build out character by character skipping "${target}".`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [dn, vi] = coords(s, 15, 2);
      const n = 3 + dn;
      const v = vi === 0 ? "i" : "n";
      return {
        conceptTag: "Iterating Over Plain Int Bug",
        type: "find-bug",
        question: `Why does "for ${v} in ${n}:" raise a TypeError?`,
        codeSnippet: `for ${v} in ${n}:\n    print(${v})`,
        correct: `Integers are not iterable—you must write for ${v} in range(${n}):`,
        distractors: [`Loop variable cannot be named ${v}`, `Missing parentheses around ${n}`, `SyntaxError`],
        explanation: `for loops require an iterable (like range(${n}), a list, or a string), not a single int.`,
        hint: `How do you turn ${n} into a sequence of numbers to loop over?`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [dn, dStart] = coords(s, 8, 3);
      const n = 4 + dn;
      const start = dStart;
      return {
        conceptTag: "range() Fill",
        type: "code-fill",
        question: `Fill the blank so this prints ${start} through ${n - 1}:`,
        codeSnippet: `for i in ____(${start === 0 ? n : `${start}, ${n}`}):\n    print(i)`,
        correct: "range",
        distractors: ["len", "list", "count"],
        explanation: `range(${start === 0 ? n : `${start}, ${n}`}) generates the integers from ${start} up to ${n - 1}.`,
        hint: `Standard Python built-in for integer sequences.`,
        difficulty: "beginner",
      };
    },
  ],

  "lesson-05-03-break-and-continue": [
    (s) => {
      const [dStop, dExtra] = coords(s, 6, 4);
      const stopAt = 2 + dStop;
      const limit = stopAt + 2 + dExtra;
      const out: number[] = [];
      for (let i = 0; i < limit; i++) {
        if (i === stopAt) break;
        out.push(i);
      }
      return {
        conceptTag: "break Exits Loop Immediately",
        type: "predict-output",
        question: `What list is built before break stops the loop?`,
        codeSnippet: `nums = []\nfor i in range(${limit}):\n    if i == ${stopAt}:\n        break\n    nums.append(i)\nprint(nums)`,
        correct: `[${out.join(", ")}]`,
        distractors: [
          `[${[...out, stopAt].join(", ")}]`,
          `[${Array.from({ length: limit }, (_, i) => i).filter((x) => x !== stopAt).join(", ")}]`,
          `[${stopAt}]`,
        ],
        explanation: `When i reaches ${stopAt}, break exits the entire loop right away, so ${stopAt} and later numbers are never appended.`,
        hint: `break ends the loop completely (unlike continue).`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [dSkip, dExtra] = coords(s, 6, 4);
      const skip = 1 + dSkip;
      const limit = skip + 2 + dExtra;
      const out: number[] = [];
      for (let i = 0; i < limit; i++) {
        if (i === skip) continue;
        out.push(i);
      }
      return {
        conceptTag: "continue Skips Current Iteration",
        type: "predict-output",
        question: `What list is built when continue skips i == ${skip}?`,
        codeSnippet: `nums = []\nfor i in range(${limit}):\n    if i == ${skip}:\n        continue\n    nums.append(i)\nprint(nums)`,
        correct: `[${out.join(", ")}]`,
        distractors: [
          `[${out.slice(0, skip).join(", ")}]`,
          `[${Array.from({ length: limit }, (_, i) => i).join(", ")}]`,
          `[]`,
        ],
        explanation: `continue only skips the rest of the current iteration (i == ${skip}) and jumps to the next i in range(${limit}).`,
        hint: `continue skips ONE pass, then keeps looping.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [dTarget, hit] = coords(s, 7, 2);
      const target = 2 + dTarget;
      const limit = hit === 0 ? target + 2 : target - 1;
      let hitBreak = false;
      for (let i = 1; i <= limit; i++) {
        if (i === target) {
          hitBreak = true;
          break;
        }
      }
      return {
        conceptTag: "Loop else Clause with break",
        type: "predict-output",
        question: `In Python, a loop's else block runs ONLY if break was NOT triggered. What prints?`,
        codeSnippet: `for i in range(1, ${limit + 1}):\n    if i == ${target}:\n        print("found")\n        break\nelse:\n    print("done")`,
        correct: hitBreak ? "found" : "done",
        distractors: [hitBreak ? "done" : "found", "found\\ndone", "SyntaxError"],
        explanation: hitBreak
          ? `Because i == ${target} triggered break, the loop's else clause is skipped and only "found" prints.`
          : `Because i never reached ${target}, the loop finished normally without break, so the else clause prints "done".`,
        hint: `Think of loop else as "no-break".`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [dInner, dOuter] = coords(s, 4, 4);
      const innerBreak = 1 + dInner;
      const outerCount = 2 + dOuter;
      let hits = 0;
      for (let i = 0; i < outerCount; i++) {
        for (let j = 0; j < 6; j++) {
          if (j === innerBreak) break;
          hits++;
        }
      }
      return {
        conceptTag: "Nested Loop break Scope",
        type: "predict-output",
        question: `In nested loops, how many times does hits increment?`,
        codeSnippet: `hits = 0\nfor i in range(${outerCount}):\n    for j in range(6):\n        if j == ${innerBreak}:\n            break\n        hits += 1\nprint(hits)`,
        correct: String(hits),
        distractors: [String(innerBreak), String(outerCount * 6), "0"].filter((x, i, arr) => x !== String(hits) && arr.indexOf(x) === i),
        explanation: `break only exits the INNER loop (j), while the outer loop continues all ${outerCount} rounds: ${outerCount} * ${innerBreak} = ${hits}.`,
        hint: `break only breaks out of its own innermost loop.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [dSkip, dLimit] = coords(s, 5, 3);
      const skipVal = 1 + dSkip;
      const limit = skipVal + 3 + dLimit;
      return {
        conceptTag: "continue Before Increment Bug",
        type: "find-bug",
        question: `Why does this while loop hang forever once i hits ${skipVal}?`,
        codeSnippet: `i = 0\nwhile i < ${limit}:\n    if i == ${skipVal}:\n        continue\n    print(i)\n    i += 1`,
        correct: `continue jumps back to while before i += 1 executes, trapping i at ${skipVal}`,
        distractors: [`continue is only allowed in for loops`, `SyntaxError`, `i += 1 resets i`],
        explanation: `When i == ${skipVal}, continue skips i += 1 at the bottom, so i stays ${skipVal} forever. Increment i before continue or use a for loop.`,
        hint: `Trace i when i reaches ${skipVal}.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [dLim, dStart] = coords(s, 14, 2);
      const limit = 8 + dLim * 2;
      const start = 1 + dStart;
      let x = start;
      while (true) {
        if (x * 2 > limit) break;
        x *= 2;
      }
      return {
        conceptTag: "while True with break",
        type: "predict-output",
        question: `What does this while True loop print before breaking?`,
        codeSnippet: `x = ${start}\nwhile True:\n    if x * 2 > ${limit}:\n        break\n    x *= 2\nprint(x)`,
        correct: String(x),
        distractors: [String(x * 2), String(start - 1), "Infinite loop"],
        explanation: `x doubles while x * 2 <= ${limit}; once ${x * 2} > ${limit}, break exits and prints ${x}.`,
        hint: `Check the condition right before x doubles each step.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [dt, useBreak] = coords(s, 10, 2);
      const target = 3 + dt;
      if (useBreak === 0) {
        return {
          conceptTag: "Pick break vs continue",
          type: "code-fill",
          question: `Choose the keyword that skips negative numbers while continuing through the rest of the list:`,
          codeSnippet: `for n in [-2, ${target}, -1, ${target + 3}]:\n    if n < 0:\n        ____\n    print(n)`,
          correct: "continue",
          distractors: ["break", "return", "pass"],
          explanation: `continue skips printing the negative item and moves directly to the next element; break would stop before reaching ${target + 3}, and pass wouldn't skip print(n).`,
          hint: `We want to skip just the negative items, not abort the loop.`,
          difficulty: "intermediate",
        };
      }
      return {
        conceptTag: "Stop Early with break",
        type: "code-fill",
        question: `Choose the keyword that stops searching immediately once ${target} is found:`,
        codeSnippet: `for n in [1, ${target}, ${target + 2}, ${target + 4}]:\n    if n == ${target}:\n        ____`,
        correct: "break",
        distractors: ["continue", "pass", "skip"],
        explanation: `break exits the loop immediately once ${target} is matched.`,
        hint: `Which keyword terminates the loop early?`,
        difficulty: "intermediate",
      };
    },
  ],

  // --------------------------------------------------------------------------
  // MODULE 6: COLLECTIONS
  // --------------------------------------------------------------------------
  "lesson-06-01-python-lists": [
    (s) => {
      const [dBase, dStep, idx] = coords(s, 12, 4, 5);
      const base = 10 + dBase;
      const step = 3 + dStep;
      const arr = [base, base + step, base + step * 2, base + step * 3, base + step * 4];
      return {
        conceptTag: "Zero-Based Positive Indexing",
        type: "predict-output",
        question: `What element is at index ${idx}?`,
        codeSnippet: `nums = [${arr.join(", ")}]\nprint(nums[${idx}])`,
        correct: String(arr[idx]),
        distractors: [
          String(arr[(idx + 1) % arr.length]),
          String(arr[(idx + 2) % arr.length]),
          "IndexError",
        ],
        explanation: `Python lists are 0-indexed: index 0 is ${arr[0]}, so index ${idx} is ${arr[idx]}.`,
        hint: `Start counting positions from 0.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [fi, ni] = coords(s, FRUITS.length, 4);
      const f0 = pickAt(FRUITS, fi);
      const f1 = pickAt(FRUITS, fi + 1);
      const f2 = pickAt(FRUITS, fi + 2);
      const f3 = pickAt(FRUITS, fi + 3);
      const arr = [f0, f1, f2, f3];
      const negIdx = -1 - ni; // -1..-4
      const expected = arr[arr.length + negIdx];
      return {
        conceptTag: "Negative List Indexing",
        type: "predict-output",
        question: `What does negative index ${negIdx} select from the end?`,
        codeSnippet: `items = ["${arr.join('", "')}"]\nprint(items[${negIdx}])`,
        correct: expected,
        distractors: arr.filter((x) => x !== expected),
        explanation: `-1 is the last item (${arr[3]}), -2 is second-to-last (${arr[2]}), etc., so items[${negIdx}] is "${expected}".`,
        hint: `Negative indices count backward starting with -1 as the last element.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [db, dStart, dSpan] = coords(s, 10, 3, 2);
      const b = 1 + db;
      const arr = [b, b + 1, b + 2, b + 3, b + 4, b + 5];
      const start = dStart;
      const end = start + 2 + dSpan;
      const sliced = arr.slice(start, end);
      return {
        conceptTag: "List Slicing [start:stop]",
        type: "predict-output",
        question: `What sublist does slicing [${start}:${end}] return?`,
        codeSnippet: `a = [${arr.join(", ")}]\nprint(a[${start}:${end}])`,
        correct: `[${sliced.join(", ")}]`,
        distractors: [
          `[${arr.slice(start, end + 1).join(", ")}]`,
          `[${arr.slice(Math.max(0, start - 1), end - 1).join(", ")}]`,
          `[${sliced.slice(0, -1).join(", ")}]`,
        ],
        explanation: `Slicing a[${start}:${end}] starts at index ${start} and stops BEFORE index ${end}: [${sliced.join(", ")}].`,
        hint: `End index ${end} is exclusive in Python slices.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [dk, dStep] = coords(s, 12, 3);
      const k = 1 + dk;
      const gap = 1 + dStep;
      const arr = [k, k + gap, k + gap * 2, k + gap * 3];
      return {
        conceptTag: "Reverse Slice [::-1]",
        type: "predict-output",
        question: `What does slicing with step -1 produce?`,
        codeSnippet: `vals = [${arr.join(", ")}]\nprint(vals[::-1])`,
        correct: `[${[...arr].reverse().join(", ")}]`,
        distractors: [`[${arr.join(", ")}]`, `[${arr[arr.length - 1]}]`, `[]`],
        explanation: `[::-1] steps backward through the entire list, returning a reversed copy.`,
        hint: `Step -1 walks from end to start.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [da, dn, useCopy] = coords(s, 10, 10, 2);
      const a0 = 10 + da;
      const newVal = 80 + dn;
      return {
        conceptTag: "List Aliasing vs .copy()",
        type: "predict-output",
        question: useCopy === 1
          ? `What does a[0] print when b is created with .copy()?`
          : `Careful! b = a creates an alias to the SAME list. What does a[0] print?`,
        codeSnippet: `a = [${a0}, 20]\nb = ${useCopy === 1 ? "a.copy()" : "a"}\nb[0] = ${newVal}\nprint(a[0])`,
        correct: String(useCopy === 1 ? a0 : newVal),
        distractors: [String(useCopy === 1 ? newVal : a0), "IndexError", "None"],
        explanation: useCopy === 1
          ? `a.copy() creates an independent shallow copy, so changing b[0] leaves a[0] as ${a0}.`
          : `Without .copy(), b and a reference the exact same list in memory—modifying b[0] also changes a[0] to ${newVal}.`,
        hint: `Does b = a create a new list or another reference to a?`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [dOff, dIdx] = coords(s, 10, 5);
      const arr = [10 + dOff, 20 + dOff, 30 + dOff];
      const badIdx = 3 + dIdx;
      return {
        conceptTag: "IndexError Out of Range",
        type: "find-bug",
        question: `What happens when accessing index ${badIdx} of a 3-item list?`,
        codeSnippet: `nums = [${arr.join(", ")}]\nprint(nums[${badIdx}])`,
        correct: "IndexError: list index out of range",
        distractors: ["Prints None", "Wraps around to index 0", "SyntaxError"],
        explanation: `A 3-element list only has valid positive indices 0, 1, and 2. Accessing index ${badIdx} raises IndexError.`,
        hint: `Valid indices for length 3 are 0, 1, 2 (or -1, -2, -3).`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [dBase, rc] = coords(s, 12, 4);
      const r0 = [1 + dBase, 2 + dBase];
      const r1 = [20 + dBase, 30 + dBase];
      const r = rc % 2;
      const c = (rc >> 1) % 2;
      return {
        conceptTag: "Nested 2D List Indexing",
        type: "predict-output",
        question: `What element does grid[${r}][${c}] retrieve?`,
        codeSnippet: `grid = [[${r0[0]}, ${r0[1]}], [${r1[0]}, ${r1[1]}]]\nprint(grid[${r}][${c}])`,
        correct: String((r === 0 ? r0 : r1)[c]),
        distractors: [
          String((r === 0 ? r1 : r0)[c]),
          String((r === 0 ? r0 : r1)[1 - c]),
          "IndexError",
        ],
        explanation: `grid[${r}] selects sublist [${(r === 0 ? r0 : r1).join(", ")}], and [${c}] picks item ${c} from it.`,
        hint: `First index picks row, second picks column.`,
        difficulty: "intermediate",
      };
    },
  ],

  "lesson-06-02-list-methods": [
    (s) => {
      const [da, dExtra] = coords(s, 8, 12);
      const a = 1 + da;
      const b = a + 2;
      const extra = 20 + dExtra;
      return {
        conceptTag: ".append() vs .extend()",
        type: "predict-output",
        question: `What does .append([${extra}, ${extra + 1}]) do vs .extend()?`,
        codeSnippet: `nums = [${a}, ${b}]\nnums.append([${extra}, ${extra + 1}])\nprint(len(nums))`,
        correct: "3",
        distractors: ["4", "2", "TypeError"],
        explanation: `.append([${extra}, ${extra + 1}]) adds the inner list as ONE single nested element, making length 3! (.extend() would flatten to 4.)`,
        hint: `append() always adds exactly 1 item to the end.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [da, popMode] = coords(s, 15, 2);
      const a = 10 + da;
      const b = 30 + da;
      const c = 50 + da;
      const arr = [a, b, c];
      const popped = popMode === 0 ? arr.pop()! : arr.shift()!;
      return {
        conceptTag: ".pop() Return & Mutation",
        type: "predict-output",
        question: `What does .pop(${popMode === 0 ? "" : "0"}) print?`,
        codeSnippet: `nums = [${a}, ${b}, ${c}]\nx = nums.pop(${popMode === 0 ? "" : "0"})\nprint(x, len(nums))`,
        correct: `${popped} 2`,
        distractors: [`None 2`, `${popped} 3`, `[${arr.join(", ")}] 2`],
        explanation: `.pop(${popMode === 0 ? "" : "0"}) removes and returns ${popped}, leaving ${arr.length} items in nums.`,
        hint: `Unlike .append() or .sort(), .pop() returns the removed item.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [da, dIns, pos] = coords(s, 8, 10, 3);
      const a = 2 + da;
      const b = a + 3;
      const ins = 80 + dIns;
      const arr = [a, b];
      arr.splice(pos, 0, ins);
      const ansStr = `[${arr.join(", ")}]`;
      return {
        conceptTag: ".insert(index, value)",
        type: "predict-output",
        question: `What list results after calling .insert(${pos}, ${ins})?`,
        codeSnippet: `vals = [${a}, ${b}]\nvals.insert(${pos}, ${ins})\nprint(vals)`,
        correct: ansStr,
        distractors: [
          `[${ins}, ${a}, ${b}]`,
          `[${a}, ${b}, ${ins}]`,
          `[${a}, ${ins}, ${b}]`,
        ].filter((d) => d !== ansStr).concat(`[${b}, ${a}]`).slice(0, 3),
        explanation: `insert(${pos}, ${ins}) places ${ins} at index ${pos} and shifts following items right.`,
        hint: `Index 0 is before all items; index 1 is between item 0 and item 1.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [dDup, dOther] = coords(s, 10, 6);
      const dup = 5 + dDup;
      const other = dup + 2 + dOther;
      return {
        conceptTag: ".remove() First Occurrence Only",
        type: "predict-output",
        question: `Does .remove(${dup}) remove all occurrences of ${dup} or only the first?`,
        codeSnippet: `nums = [${dup}, ${other}, ${dup}]\nnums.remove(${dup})\nprint(nums)`,
        correct: `[${other}, ${dup}]`,
        distractors: [`[${other}]`, `[${dup}, ${other}]`, "ValueError"],
        explanation: `.remove(val) deletes only the FIRST matching element from the left, leaving [${other}, ${dup}].`,
        hint: `Only the leftmost match is removed.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [da, db] = coords(s, 10, 5);
      const a = 6 + da;
      const b = 1 + db;
      return {
        conceptTag: "In-Place Methods Return None Trap",
        type: "find-bug",
        question: `Why does this print None instead of the updated list?`,
        codeSnippet: `nums = [${a}, ${b}]\nnums = nums.sort()\nprint(nums)`,
        correct: `.sort() mutates the list in-place and returns None (same for .append() and .reverse())`,
        distractors: [`.sort() requires reverse=True`, `Cannot sort integers`, `SyntaxError`],
        explanation: `Write nums.sort() on its own line without assigning it back to nums—or use sorted(nums) to return a new sorted list.`,
        hint: `In-place list methods return None.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [da, dm] = coords(s, 9, 9);
      const a = 1 + da;
      const missing = 90 + dm;
      return {
        conceptTag: ".remove() Missing ValueError",
        type: "find-bug",
        question: `What happens if you call .remove(${missing}) when ${missing} is not in the list?`,
        codeSnippet: `nums = [${a}, ${a + 1}, ${a + 2}]\nnums.remove(${missing})`,
        correct: "ValueError: list.remove(x): x not in list",
        distractors: ["Does nothing silently", "Returns False", "IndexError"],
        explanation: `.remove() raises a ValueError if the value is absent; check "if ${missing} in nums:" first to stay safe.`,
        hint: `Check membership before removing an uncertain value.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [dt, mode] = coords(s, 10, 2);
      const target = 4 + dt;
      const arr = mode === 0 ? [target, target + 2, target, target + 5, target] : [target + 1, target, target, target + 3];
      const expected = mode === 0 ? "3" : "2";
      return {
        conceptTag: ".count() Method",
        type: "predict-output",
        question: `What does .count(${target}) return?`,
        codeSnippet: `nums = [${arr.join(", ")}]\nprint(nums.count(${target}))`,
        correct: expected,
        distractors: [mode === 0 ? "2" : "3", String(arr.length), "True"],
        explanation: `${target} appears ${expected} times in the list, so nums.count(${target}) returns ${expected}.`,
        hint: `Count how many elements equal ${target}.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [ii, bIdx] = coords(s, ITEMS.length, ITEMS.length);
      const item = pickAt(ITEMS, ii);
      const starter = pickAt(ITEMS, (bIdx + 1) % ITEMS.length);
      return {
        conceptTag: "Pick List Method",
        type: "code-fill",
        question: `Which method adds "${item}" to the end of bag?`,
        codeSnippet: `bag = ["${starter}"]\nbag.____("${item}")`,
        correct: "append",
        distractors: ["push", "add", "insert"],
        explanation: `Python lists use .append(x) to add a single item at the end (whereas sets use .add() and JS arrays use .push()).`,
        hint: `Standard Python list method to add at the end.`,
        difficulty: "beginner",
      };
    },
  ],

  "lesson-06-03-looping-through-lists": [
    (s) => {
      const [dt, strict] = coords(s, 10, 2);
      const thresh = 5 + dt;
      const nums = [thresh - 2, thresh + 3, thresh, thresh + 6, thresh - 1];
      let count = 0;
      for (const n of nums) if (strict === 0 ? n > thresh : n >= thresh) count++;
      const op = strict === 0 ? ">" : ">=";
      return {
        conceptTag: "Counting Matches in a List",
        type: "predict-output",
        question: `What count prints after filtering this list?`,
        codeSnippet: `nums = [${nums.join(", ")}]\ncount = 0\nfor n in nums:\n    if n ${op} ${thresh}:\n        count += 1\nprint(count)`,
        correct: String(count),
        distractors: [String(count + 1), String(nums.length), "0"],
        explanation: `Checking n ${op} ${thresh} increments count ${count} times.`,
        hint: `Note ${op} ${strict === 0 ? "excludes" : "includes"} ${thresh}.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [fi, start] = coords(s, FRUITS.length, 3);
      const f0 = pickAt(FRUITS, fi);
      const f1 = pickAt(FRUITS, (fi + 1) % FRUITS.length);
      return {
        conceptTag: "enumerate() Index + Value",
        type: "predict-output",
        question: `What does enumerate() with start=${start} print on the second item?`,
        codeSnippet: `items = ["${f0}", "${f1}"]\nout = []\nfor idx, name in enumerate(items, start=${start}):\n    out.append(f"{idx}:{name}")\nprint(out[1])`,
        correct: `${start + 1}:${f1}`,
        distractors: [`${start}:${f1}`, `${start + 1}:${f0}`, `1:${f0}`],
        explanation: `Item 0 gets index ${start} ("${start}:${f0}") and item 1 gets index ${start + 1} ("${start + 1}:${f1}").`,
        hint: `enumerate yields (index, element) pairs starting from start=${start}.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [dm, dn] = coords(s, 5, 5);
      const mult = 2 + dm;
      const nums = [1 + dn, 2 + dn, 4 + dn, 6 + dn];
      const res = nums.filter((n) => n % 2 === 0).map((n) => n * mult);
      return {
        conceptTag: "List Comprehension",
        type: "predict-output",
        question: `What list does this filtered list comprehension build?`,
        codeSnippet: `nums = [${nums.join(", ")}]\nres = [x * ${mult} for x in nums if x % 2 == 0]\nprint(res)`,
        correct: `[${res.join(", ")}]`,
        distractors: [
          `[${nums.map((n) => n * mult).join(", ")}]`,
          `[${nums.filter((n) => n % 2 === 0).join(", ")}]`,
          `[${nums.filter((n) => n % 2 !== 0).map((n) => n * mult).join(", ")}]`,
        ],
        explanation: `Only even elements (x % 2 == 0) are kept and multiplied by ${mult}: [${res.join(", ")}].`,
        hint: `Read right-to-left: filter with "if", then transform with "x * ${mult}".`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [da, db, dc] = coords(s, 8, 8, 4);
      const a = 4 + da;
      const b = 12 + db;
      const c = 7 + dc * 3;
      const maxV = Math.max(a, b, c);
      return {
        conceptTag: "Finding Maximum Manually",
        type: "predict-output",
        question: `What does this manual max-finder print?`,
        codeSnippet: `vals = [${a}, ${b}, ${c}]\nbest = vals[0]\nfor v in vals:\n    if v > best:\n        best = v\nprint(best)`,
        correct: String(maxV),
        distractors: [String(a), String(c), String(a + b + c)].filter((x, i, arr) => x !== String(maxV) && arr.indexOf(x) === i).concat("0").slice(0, 3),
        explanation: `best updates whenever v exceeds the current best, finishing at ${maxV}.`,
        hint: `Track best across all 3 items.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [da, db] = coords(s, 10, 10);
      const a = 5 + da;
      const b = 15 + db;
      return {
        conceptTag: "Rebinding Loop Variable Does Not Mutate List",
        type: "predict-output",
        question: `Does setting x = 0 inside "for x in nums:" change nums?`,
        codeSnippet: `nums = [${a}, ${b}]\nfor x in nums:\n    x = 0\nprint(nums)`,
        correct: `[${a}, ${b}]`,
        distractors: [`[0, 0]`, `[0, ${b}]`, "TypeError"],
        explanation: `x is just a local variable name holding each item temporarily; rebinding x = 0 does not modify the list! Use indices (nums[i] = 0) or build a new list.`,
        hint: `Reassigning the loop variable leaves the original list untouched.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [ni, dp1, dp2] = coords(s, NAMES.length, 8, 4);
      const w1 = pickAt(NAMES, ni);
      const w2 = pickAt(NAMES, (ni + 1) % NAMES.length);
      const p1 = 10 + dp1;
      const p2 = 20 + dp2 * 2;
      return {
        conceptTag: "zip() Parallel Iteration",
        type: "predict-output",
        question: `What does zip() pair on the first iteration?`,
        codeSnippet: `names = ["${w1}", "${w2}"]\npts = [${p1}, ${p2}]\npairs = list(zip(names, pts))\nprint(pairs[0])`,
        correct: `('${w1}', ${p1})`,
        distractors: [`['${w1}', ${p1}]`, `('${w2}', ${p2})`, `('${w1}', '${w2}')`],
        explanation: `zip() pairs corresponding items from both lists into tuples: ('${w1}', ${p1}) first.`,
        hint: `zip yields tuples combining index 0 with index 0, index 1 with index 1, etc.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [dk, dTail] = coords(s, 8, 4);
      const k = 2 + dk;
      const tail = 3 + dTail;
      return {
        conceptTag: "Transform & Append",
        type: "code-fill",
        question: `Fill in the blank to square each number into out:`,
        codeSnippet: `out = []\nfor n in [1, ${k}, ${tail}]:\n    out.append(____)`,
        correct: "n ** 2",
        distractors: ["n * 2", "n + 2", "2 ** n"],
        explanation: `n ** 2 computes the square of each item before appending it to out.`,
        hint: `Square means power of 2.`,
        difficulty: "beginner",
      };
    },
  ],

  "lesson-06-04-python-dictionaries": [
    (s) => {
      const [dhp, dlvl, fi] = coords(s, 15, 8, 2);
      const hp = 50 + dhp * 5;
      const lvl = 1 + dlvl;
      const name = pickAt(NAMES, Math.floor(s / 15) % NAMES.length);
      const field = fi === 0 ? "hp" : "lvl";
      return {
        conceptTag: "Dictionary Key Lookup",
        type: "predict-output",
        question: `What value is printed by accessing key "${field}"?`,
        codeSnippet: `hero = {"name": "${name}", "hp": ${hp}, "lvl": ${lvl}}\nprint(hero["${field}"])`,
        correct: String(field === "hp" ? hp : lvl),
        distractors: [String(field === "hp" ? lvl : hp), name, "KeyError"],
        explanation: `Dictionaries map keys to values; hero["${field}"] returns ${field === "hp" ? hp : lvl}.`,
        hint: `Look up the value paired with "${field}".`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const keys = ["mana", "shield", "coins", "xp", "armor"];
      const [dhp, df, ki] = coords(s, 10, 10, keys.length);
      const hp = 80 + dhp * 2;
      const fallback = 10 + df;
      const missingKey = pickAt(keys, ki);
      return {
        conceptTag: "Safe .get() With Default",
        type: "predict-output",
        question: `What does .get("${missingKey}", ${fallback}) return when "${missingKey}" is absent?`,
        codeSnippet: `stats = {"hp": ${hp}}\nprint(stats.get("${missingKey}", ${fallback}))`,
        correct: String(fallback),
        distractors: [String(hp), "None", "KeyError"],
        explanation: `.get(key, default) returns the default (${fallback}) instead of crashing with a KeyError when the key is missing.`,
        hint: `Check whether "${missingKey}" exists in stats.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const keys = ["gold", "gems", "stars", "bolts", "keys"];
      const [ki, dc] = coords(s, keys.length, 15);
      const key = pickAt(keys, ki);
      return {
        conceptTag: "Missing Key Raises KeyError",
        type: "find-bug",
        question: `What happens when using square brackets [ ] for a missing dictionary key?`,
        codeSnippet: `bag = {"coins": ${10 + dc}}\nprint(bag["${key}"])`,
        correct: `KeyError: '${key}'`,
        distractors: ["Prints None", "Prints 0", "Creates the key automatically"],
        explanation: `Direct bracket indexing d["${key}"] raises KeyError if the key is missing; use d.get("${key}") when a key might not exist.`,
        hint: `Direct [key] fails on missing keys, unlike .get().`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [dInit, dNext, dExt] = coords(s, 10, 10, 5);
      const init = 20 + dInit;
      const next = 60 + dNext;
      const extra = 5 + dExt;
      return {
        conceptTag: "Updating & Adding Dict Keys",
        type: "predict-output",
        question: `What is printed after overwriting one key and adding another?`,
        codeSnippet: `d = {"a": ${init}}\nd["a"] = ${next}\nd["b"] = ${extra}\nprint(len(d), d["a"])`,
        correct: `2 ${next}`,
        distractors: [`3 ${next}`, `2 ${init}`, `1 ${next}`],
        explanation: `Assigning an existing key ("a") overwrites ${init} with ${next} (length stays 1), then assigning "b" adds a second entry -> length 2.`,
        hint: `Dictionary keys are unique.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [ii, fi, dv] = coords(s, ITEMS.length, FRUITS.length, 5);
      const val = 10 + dv;
      const k = pickAt(ITEMS, ii);
      const v = pickAt(FRUITS, fi);
      return {
        conceptTag: "'in' Checks Keys Only",
        type: "predict-output",
        question: `Does "${v}" in d check dictionary keys or values?`,
        codeSnippet: `d = {"${k}": "${v}", "qty": ${val}}\nprint("${v}" in d, "${k}" in d)`,
        correct: "False True",
        distractors: ["True True", "True False", "False False"],
        explanation: `"x in d" checks only dictionary KEYS (not values!), so "${v}" in d is False while "${k}" in d is True.`,
        hint: `Membership tests with "in" check keys unless you call d.values().`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const words = ["aba", "bob", "pip", "dad", "pop", "mam", "did", "abca", "xyx", "noon"];
      const [wi, mode] = coords(s, words.length, 2);
      const word = pickAt(words, wi);
      const ch = word[mode === 0 ? 0 : 1];
      const count = word.split("").filter((c) => c === ch).length;
      return {
        conceptTag: "Frequency Counter Pattern",
        type: "predict-output",
        question: `What count does this dictionary frequency loop store for '${ch}'?`,
        codeSnippet: `counts = {}\nfor ch in "${word}":\n    counts[ch] = counts.get(ch, 0) + 1\nprint(counts["${ch}"])`,
        correct: String(count),
        distractors: [String(count + 1), String(count === 1 ? 2 : 1), "KeyError"],
        explanation: `counts.get(ch, 0) starts at 0 and adds 1 each time '${ch}' occurs in "${word}" -> ${count}.`,
        hint: `Count how many times '${ch}' appears in "${word}".`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [dp, dd] = coords(s, 20, 5);
      const price = 15 + dp;
      const def = dd * 5;
      return {
        conceptTag: "Dictionary Access Fill",
        type: "code-fill",
        question: `Safely read "discount" with fallback ${def} if missing:`,
        codeSnippet: `item = {"price": ${price}}\ndisc = item.____("discount", ${def})`,
        correct: "get",
        distractors: ["find", "fetch", "pop_item"],
        explanation: `.get(key, default) safely returns the value or default without modifying the dictionary or raising KeyError.`,
        hint: `Three-letter safe dictionary lookup method.`,
        difficulty: "intermediate",
      };
    },
  ],

  // --------------------------------------------------------------------------
  // MODULE 7: FUNCTIONS & REUSABLE BLOCKS
  // --------------------------------------------------------------------------
  "lesson-07-01-creating-functions": [
    (s) => {
      const [li, ii, fi] = coords(s, LANGS.length, ITEMS.length, FUNCS.length);
      const msg = pickAt(LANGS, li);
      const after = pickAt(ITEMS, ii);
      const fn = pickAt(FUNCS, fi);
      return {
        conceptTag: "Defining Without Calling",
        type: "predict-output",
        question: `Notice whether ${fn}() is actually called! What prints?`,
        codeSnippet: `def ${fn}():\n    print("${msg}")\n\nprint("${after}")`,
        correct: after,
        distractors: [`${msg}\\n${after}`, msg, "Nothing"],
        explanation: `def ${fn}(): only defines the function—its body does not run until you call ${fn}(). Only "${after}" prints.`,
        hint: `Check if ${fn}() is ever invoked with parentheses.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const aWords = ["A", "Start", "Go", "Ping", "Up"];
      const bWords = ["B", "Mid", "Run", "Pong", "End"];
      const [ai, bi, fi] = coords(s, aWords.length, bWords.length, FUNCS.length);
      const a = pickAt(aWords, ai);
      const b = pickAt(bWords, bi);
      const fn = pickAt(FUNCS, fi);
      return {
        conceptTag: "Call Execution Order",
        type: "predict-output",
        question: `Trace the exact output order:`,
        codeSnippet: `def ${fn}():\n    print("${a}")\n\nprint("${b}")\n${fn}()\nprint("${b}")`,
        correct: `${b}\\n${a}\\n${b}`,
        distractors: [`${a}\\n${b}\\n${b}`, `${b}\\n${b}\\n${a}`, `${a}\\n${b}`],
        explanation: `Defining ${fn}() prints nothing; then "${b}" prints, calling ${fn}() prints "${a}", and finally "${b}" prints again.`,
        hint: `Follow top-to-bottom execution outside def, jumping into def only when called.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [ni, fi] = coords(s, NAMES.length, FUNCS.length);
      const val = pickAt(NAMES, ni);
      const fn = pickAt(FUNCS, fi);
      return {
        conceptTag: "Implicit None Return",
        type: "predict-output",
        question: `What does calling a function with NO return statement evaluate to?`,
        codeSnippet: `def ${fn}():\n    print("${val}")\n\nres = ${fn}()\nprint(res)`,
        correct: `${val}\\nNone`,
        distractors: [`${val}\\n${val}`, val, "SyntaxError"],
        explanation: `${fn}() prints "${val}", then implicitly returns None because it has no return statement.`,
        hint: `Functions without return always return None.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [ii, fi] = coords(s, ITEMS.length, FUNCS.length);
      const word = pickAt(ITEMS, ii);
      const fn = pickAt(FUNCS, fi);
      return {
        conceptTag: "Calling Function Before Definition",
        type: "find-bug",
        question: `Why does calling ${fn}() on line 1 raise NameError?`,
        codeSnippet: `${fn}()\ndef ${fn}():\n    print("${word}")`,
        correct: `Python executes top to bottom, so ${fn}() is not defined yet on line 1`,
        distractors: [
          `Functions must take at least one parameter`,
          `Missing return statement`,
          `IndentationError`,
        ],
        explanation: `A function must be defined before the code that invokes it executes at module top-level.`,
        hint: `Check the order of the call vs the def.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [dn, fi] = coords(s, 15, FUNCS.length);
      const n = 1 + dn;
      const fn = pickAt(FUNCS, fi);
      return {
        conceptTag: "Forgetting Parentheses ()",
        type: "predict-output",
        question: `What happens if you assign alias = ${fn} instead of calling ${fn}()?`,
        codeSnippet: `def ${fn}():\n    return ${n}\n\nalias = ${fn}\nprint(callable(alias), alias())`,
        correct: `True ${n}`,
        distractors: [`False ${n}`, `${n} ${n}`, "TypeError"],
        explanation: `Without parentheses, ${fn} refers to the function object itself, and alias() calls it to return ${n}.`,
        hint: `Functions are first-class objects in Python.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const names = ["reset", "build", "render", "check", "clear", "load", "save", "init", "show", "draw"];
      const words = ["ok", "done", "ready", "go", "hi"];
      const [ni, wi] = coords(s, names.length, words.length);
      const name = pickAt(names, ni);
      const w = pickAt(words, wi);
      return {
        conceptTag: "def Syntax Fill",
        type: "code-fill",
        question: `Complete the function header properly:`,
        codeSnippet: `____ ${name}():\n    print("${w}")`,
        correct: "def",
        distractors: ["function", "func", "fn"],
        explanation: `Python defines functions using the def keyword followed by name() and a colon.`,
        hint: `Three-letter keyword short for "define".`,
        difficulty: "beginner",
      };
    },
    (s) => {
      const [dReps, dStep, dInit] = coords(s, 5, 5, 3);
      const reps = 2 + dReps;
      const step = 3 + dStep;
      const init = dInit;
      return {
        conceptTag: "Calling Function in a Loop",
        type: "predict-output",
        question: `What does calling bump() inside a loop accumulate?`,
        codeSnippet: `def bump(n):\n    return n + ${step}\n\nx = ${init}\nfor _ in range(${reps}):\n    x = bump(x)\nprint(x)`,
        correct: String(init + reps * step),
        distractors: [String(init + step), String(init + reps + step), String(init + (reps - 1) * step)],
        explanation: `bump() adds ${step} each time, called ${reps} times starting from ${init} -> ${init + reps * step}.`,
        hint: `Add ${step} a total of ${reps} times starting at ${init}.`,
        difficulty: "intermediate",
      };
    },
  ],

  "lesson-07-02-parameters-and-arguments": [
    (s) => {
      const [da, db] = coords(s, 14, 12);
      const a = 10 + da;
      const b = 2 + db;
      return {
        conceptTag: "Positional Argument Order",
        type: "predict-output",
        question: `Positional arguments bind left-to-right. What prints?`,
        codeSnippet: `def diff(first, second):\n    return first - second\n\nprint(diff(${b}, ${a}))`,
        correct: String(b - a),
        distractors: [String(a - b), String(a + b), "TypeError"],
        explanation: `first receives ${b} and second receives ${a}, so ${b} - ${a} = ${b - a}.`,
        hint: `Match each argument by its exact position.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [da, db] = coords(s, 10, 12);
      const a = 3 + da;
      const b = 10 + db;
      return {
        conceptTag: "Keyword Arguments",
        type: "predict-output",
        question: `When passed by keyword name, order doesn't matter. What prints?`,
        codeSnippet: `def calc(x, y):\n    return x * 2 + y\n\nprint(calc(y=${a}, x=${b}))`,
        correct: String(b * 2 + a),
        distractors: [String(a * 2 + b), String((a + b) * 2), "SyntaxError"],
        explanation: `x is explicitly ${b} and y is ${a}, giving ${b} * 2 + ${a} = ${b * 2 + a}.`,
        hint: `Check which variable gets x= and which gets y=.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [dBase, dDef, override] = coords(s, 15, 6, 2);
      const base = 10 + dBase;
      const defBonus = 5 + dDef;
      const customBonus = 20 + (dBase % 7);
      const ans = override === 1 ? base + customBonus : base + defBonus;
      return {
        conceptTag: "Default Parameter Values",
        type: "predict-output",
        question: `What value does this call return?`,
        codeSnippet: `def add_pts(base, bonus=${defBonus}):\n    return base + bonus\n\nprint(add_pts(${base}${override === 1 ? `, ${customBonus}` : ""}))`,
        correct: String(ans),
        distractors: [
          String(override === 1 ? base + defBonus : base + customBonus),
          String(base),
          "TypeError",
        ],
        explanation: override === 1
          ? `Passing ${customBonus} overrides default ${defBonus}: ${base} + ${customBonus} = ${ans}.`
          : `Omitting bonus uses its default ${defBonus}: ${base} + ${defBonus} = ${ans}.`,
        hint: `Default values apply only when the argument is omitted.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [d1, countIdx] = coords(s, 10, 3);
      const args = [1 + d1, 3 + d1, 5 + d1, 7 + d1];
      const count = 2 + countIdx;
      const used = args.slice(0, count);
      const sum = used.reduce((x, y) => x + y, 0);
      return {
        conceptTag: "Variable Arguments (*args)",
        type: "predict-output",
        question: `What does *nums collect inside total()?`,
        codeSnippet: `def total(*nums):\n    return sum(nums)\n\nprint(total(${used.join(", ")}))`,
        correct: String(sum),
        distractors: [String(used[0]), String(used.length), "TypeError"],
        explanation: `*nums packs all ${used.length} positional arguments into a tuple (${used.join(", ")}), whose sum is ${sum}.`,
        hint: `*args accepts any number of positional arguments as a tuple.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [da, fi] = coords(s, 25, 2);
      const a = 4 + da;
      const fn = fi === 0 ? "multiply" : "combine";
      return {
        conceptTag: "Wrong Argument Count TypeError",
        type: "find-bug",
        question: `What error happens when calling a 2-parameter function with only 1 argument (and no default)?`,
        codeSnippet: `def ${fn}(a, b):\n    return a * b\n\nprint(${fn}(${a}))`,
        correct: `TypeError: ${fn}() missing 1 required positional argument: 'b'`,
        distractors: ["b defaults to 0", "b defaults to None", "SyntaxError"],
        explanation: `Required parameters without defaults must receive an argument, or Python raises TypeError.`,
        hint: `b has no = default value.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [dx, dy] = coords(s, 8, 8);
      const x = 1 + dx;
      const y = 10 + dy;
      return {
        conceptTag: "Mutable Default Argument Trap",
        type: "predict-output",
        question: `Watch the mutable default list []! What prints on the second call?`,
        codeSnippet: `def push(v, box=[]):\n    box.append(v)\n    return box\n\npush(${x})\nprint(push(${y}))`,
        correct: `[${x}, ${y}]`,
        distractors: [`[${y}]`, `[${x}]`, "TypeError"],
        explanation: `Default arguments are evaluated ONCE when def runs, so both calls share the exact same list! (Use box=None as best practice.)`,
        hint: `Default [] is created once at definition time, not per call.`,
        difficulty: "advanced",
      };
    },
    (s) => {
      const [dd, pn] = coords(s, 15, 2);
      const d = 1 + dd;
      const param = pn === 0 ? "tax" : "fee";
      return {
        conceptTag: "Default Parameter Syntax",
        type: "code-fill",
        question: `Set ${param}'s default value to ${d} in the parameter list:`,
        codeSnippet: `def total(price, ____):\n    return price + ${param}`,
        correct: `${param}=${d}`,
        distractors: [`${param}:${d}`, `default ${param}=${d}`, `var ${param}=${d}`],
        explanation: `Default parameters use param=value syntax inside the def parentheses.`,
        hint: `Use = without spaces or extra keywords.`,
        difficulty: "beginner",
      };
    },
  ],

  "lesson-07-03-returning-values": [
    (s) => {
      const [da, db, dm] = coords(s, 8, 7, 3);
      const a = 2 + da;
      const b = 3 + db;
      const m = 2 + dm;
      return {
        conceptTag: "Reusing Returned Values",
        type: "predict-output",
        question: `What does combining two return values compute?`,
        codeSnippet: `def scale(n):\n    return n * ${m}\n\nans = scale(${a}) + scale(${b})\nprint(ans)`,
        correct: String(a * m + b * m),
        distractors: [String((a + b) * m + 1), String(a * m), "None"],
        explanation: `scale(${a}) returns ${a * m} and scale(${b}) returns ${b * m}; adding them gives ${a * m + b * m}.`,
        hint: `Substitute each function call with its returned value.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [dn, dd] = coords(s, 15, 6);
      const n = 5 + dn;
      const dead = 90 + dd;
      return {
        conceptTag: "Early return Stops Function",
        type: "predict-output",
        question: `Does code after a return statement execute? What prints?`,
        codeSnippet: `def test(x):\n    return x + 1\n    x = ${dead}\n    return x\n\nprint(test(${n}))`,
        correct: String(n + 1),
        distractors: [String(dead), String(n), "SyntaxError"],
        explanation: `return exits the function immediately and sends ${n + 1} back to the caller. Lines below it inside the same branch are unreachable.`,
        hint: `A function stops as soon as it hits return.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [da, db] = coords(s, 12, 10);
      const a = 4 + da;
      const b = 3 + db;
      return {
        conceptTag: "print vs return TypeError",
        type: "find-bug",
        question: `Why does "add(${a}, ${b}) + 1" crash with a TypeError?`,
        codeSnippet: `def add(x, y):\n    print(x + y)\n\nresult = add(${a}, ${b}) + 1`,
        correct: `add() uses print() instead of return, so it returns None and None + 1 fails`,
        distractors: [`SyntaxError in def`, `Missing parentheses`, `add() needs global result`],
        explanation: `print() displays text to the console and returns None. Use return x + y so the caller receives the number.`,
        hint: `What value does add() hand back to result?`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [da, db] = coords(s, 10, 10);
      const a = 3 + da;
      const b = a + 4 + db;
      return {
        conceptTag: "Returning Multiple Values",
        type: "predict-output",
        question: `What does unpacking a multi-value return print?`,
        codeSnippet: `def bounds(x, y):\n    return x, y * 2\n\nlo, hi = bounds(${a}, ${b})\nprint(hi - lo)`,
        correct: String(b * 2 - a),
        distractors: [String(b - a), `(${a}, ${b * 2})`, "ValueError"],
        explanation: `return x, y * 2 returns a 2-tuple (${a}, ${b * 2}), which unpacks into lo=${a} and hi=${b * 2}, so hi - lo = ${b * 2 - a}.`,
        hint: `Comma-separated return values pack into a tuple.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [da, dAdd] = coords(s, 10, 8);
      const a = 2 + da;
      const add = 3 + dAdd;
      return {
        conceptTag: "Chained Function Calls",
        type: "predict-output",
        question: `Evaluate the inner call first, then the outer call:`,
        codeSnippet: `def inc(n):\n    return n + ${add}\n\ndef dbl(n):\n    return n * 2\n\nprint(dbl(inc(${a})))`,
        correct: String((a + add) * 2),
        distractors: [String(a * 2 + add), String(a + add), "None"],
        explanation: `inc(${a}) returns ${a + add}, then dbl(${a + add}) returns ${(a + add) * 2}.`,
        hint: `Work inside-out: inc(${a}) first.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [dn, wi] = coords(s, 14, 2);
      const n = -6 + dn;
      const tag = wi === 0 ? "yes" : "positive";
      const expected = n > 0 ? tag : "None";
      return {
        conceptTag: "Missing Fallback Branch Returns None",
        type: "predict-output",
        question: `What does check(${n}) return when there is no else return?`,
        codeSnippet: `def check(n):\n    if n > 0:\n        return "${tag}"\n\nprint(check(${n}))`,
        correct: expected,
        distractors: [expected === tag ? "None" : tag, "False", "KeyError"],
        explanation: expected === tag
          ? `${n} > 0 is True, so it returns "${tag}".`
          : `${n} > 0 is False, so execution reaches the end of the function and implicitly returns None.`,
        hint: `If no return executes, Python returns None.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [dn, mode] = coords(s, 15, 2);
      const n = 5 + dn;
      const body = mode === 0 ? "x * x" : "x + 10";
      return {
        conceptTag: "return Keyword Fill",
        type: "code-fill",
        question: `Send the computed value back to the caller:`,
        codeSnippet: `def compute(x):\n    ____ ${body}\n\nprint(compute(${n}))`,
        correct: "return",
        distractors: ["print", "yield_back", "send"],
        explanation: `return hands the computed value back to whoever called compute(${n}).`,
        hint: `Standard Python keyword to return a value from a function.`,
        difficulty: "beginner",
      };
    },
  ],

  "lesson-07-04-variable-scope": [
    (s) => {
      const [dg, dl] = coords(s, 12, 12);
      const globalVal = 10 + dg;
      const localVal = 70 + dl;
      return {
        conceptTag: "Local Shadows Global",
        type: "predict-output",
        question: `Does assigning x inside f() change the global x?`,
        codeSnippet: `x = ${globalVal}\ndef f():\n    x = ${localVal}\n\nf()\nprint(x)`,
        correct: String(globalVal),
        distractors: [String(localVal), String(globalVal + localVal), "UnboundLocalError"],
        explanation: `x = ${localVal} inside f() creates a separate LOCAL variable. After f() finishes, global x is still ${globalVal}.`,
        hint: `Assignments inside def create local variables unless "global" is declared.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [dg, dOff] = coords(s, 12, 10);
      const g = 5 + dg;
      const offset = 3 + dOff;
      return {
        conceptTag: "Reading Global Inside Function",
        type: "predict-output",
        question: `Can a function read a global variable without modifying it?`,
        codeSnippet: `rate = ${g}\ndef calc(n):\n    return n + rate\n\nprint(calc(${offset}))`,
        correct: String(g + offset),
        distractors: ["NameError", "UnboundLocalError", String(offset)],
        explanation: `Python searches local scope first, then enclosing/global scope (LEGB rule), finding rate = ${g}.`,
        hint: `Reading global variables inside functions is allowed by default.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [dg, vi] = coords(s, 20, 2);
      const g = 10 + dg;
      const v = vi === 0 ? "count" : "total";
      return {
        conceptTag: "UnboundLocalError",
        type: "find-bug",
        question: `Why does "${v} += 1" inside step() raise UnboundLocalError?`,
        codeSnippet: `${v} = ${g}\ndef step():\n    ${v} += 1\nstep()`,
        correct: `Assigning to ${v} makes it local everywhere in step(), so reading it before assignment fails`,
        distractors: [`+= does not work inside functions`, `SyntaxError`, `NameError`],
        explanation: `Because ${v} is assigned inside step(), Python marks it local, then fails reading it before it's assigned locally. Add "global ${v}" or pass ${v} as a parameter.`,
        hint: `Assigning a name anywhere in a function body makes it local to that function.`,
        difficulty: "advanced",
      };
    },
    (s) => {
      const [dg, dInc] = coords(s, 12, 10);
      const g = 2 + dg;
      const inc = 4 + dInc;
      return {
        conceptTag: "Using global Keyword",
        type: "predict-output",
        question: `What does declaring "global points" allow add_pts() to do?`,
        codeSnippet: `points = ${g}\ndef add_pts():\n    global points\n    points += ${inc}\n\nadd_pts()\nprint(points)`,
        correct: String(g + inc),
        distractors: [String(g), String(inc), "UnboundLocalError"],
        explanation: `"global points" tells Python to modify the module-level variable instead of creating a local one, changing points to ${g + inc}.`,
        hint: `global unlocks writing to the outer module variable.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const hiddenVars = ["secret", "temp", "token", "hidden", "cache"];
      const [dv, vi] = coords(s, 15, hiddenVars.length);
      const val = 40 + dv;
      const varName = pickAt(hiddenVars, vi);
      return {
        conceptTag: "Local Scope Invisible Outside",
        type: "find-bug",
        question: `What error happens when printing a local variable outside its function?`,
        codeSnippet: `def build():\n    ${varName} = ${val}\n\nbuild()\nprint(${varName})`,
        correct: `NameError: name '${varName}' is not defined`,
        distractors: [`Prints ${val}`, `Prints None`, `UnboundLocalError`],
        explanation: `${varName} lives only inside build()'s local scope and disappears as soon as build() returns.`,
        hint: `Variables created inside def cannot be read outside def.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [df, ds, mut] = coords(s, 10, 10, 2);
      const first = 1 + df;
      const second = 20 + ds;
      const mutate = mut === 0;
      return {
        conceptTag: "Mutating vs Rebinding List Parameter",
        type: "predict-output",
        question: mutate
          ? `What does calling .append(${second}) on a passed-in list print outside?`
          : `Does rebinding items = [${second}] inside f() change the caller's list?`,
        codeSnippet: mutate
          ? `def add_item(items):\n    items.append(${second})\n\nbag = [${first}]\nadd_item(bag)\nprint(bag)`
          : `def reset_list(items):\n    items = [${second}]\n\nbag = [${first}]\nreset_list(bag)\nprint(bag)`,
        correct: mutate ? `[${first}, ${second}]` : `[${first}]`,
        distractors: mutate
          ? [`[${first}]`, `[${second}]`, `[]`]
          : [`[${second}]`, `[${first}, ${second}]`, `[]`],
        explanation: mutate
          ? `Mutating the list object in-place via .append() is visible through bag outside -> [${first}, ${second}].`
          : `Reassigning the parameter name items = [${second}] only rebinds the local parameter, leaving bag as [${first}].`,
        hint: `Distinguish mutating a shared list (.append) from rebinding a local name (=).`,
        difficulty: "advanced",
      };
    },
    (s) => {
      const [dv, dm] = coords(s, 16, 3);
      const v = 5 + dv;
      const mult = 2 + dm;
      return {
        conceptTag: "LEGB Enclosing Scope",
        type: "predict-output",
        question: `Can an inner nested function read a variable from its enclosing outer function?`,
        codeSnippet: `def outer():\n    msg = ${v}\n    def inner():\n        return msg * ${mult}\n    return inner()\n\nprint(outer())`,
        correct: String(v * mult),
        distractors: [String(v), "NameError", "UnboundLocalError"],
        explanation: `Under Python's LEGB scope rule (Local -> Enclosing -> Global -> Built-in), inner() finds msg = ${v} in outer()'s enclosing scope -> ${v * mult}.`,
        hint: `Inner functions can read enclosing variables.`,
        difficulty: "intermediate",
      };
    },
    (s) => {
      const [da, dInc] = coords(s, 12, 5);
      const a = 3 + da;
      const inc = 4 + dInc;
      return {
        conceptTag: "Avoid global via return",
        type: "code-fill",
        question: `Fix the scope bug cleanly without using "global":`,
        codeSnippet: `score = ${a}\ndef boost(s):\n    return s + ${inc}\n\nscore = ____(score)`,
        correct: "boost",
        distractors: ["global", "return", "score"],
        explanation: `Passing score as an argument and assigning the returned value back (score = boost(score)) keeps functions pure and bug-free.`,
        hint: `Call the function with score and store its return value.`,
        difficulty: "intermediate",
      };
    },
  ],
};

function resolveBankKey(lessonId: string, lessonTitle: string): string {
  if (LESSON_TEMPLATES[lessonId]) return lessonId;

  const lower = `${lessonId} ${lessonTitle}`.toLowerCase();
  if (lower.includes("print") || lower.includes("sep") || lower.includes("end")) {
    return "lesson-01-02-the-print-function";
  }
  if (lower.includes("number") || lower.includes("math") || lower.includes("arithmetic")) {
    return "lesson-01-03-numbers-and-math";
  }
  if (lower.includes("comment")) return "lesson-01-04-comments";
  if (lower.includes("naming") || lower.includes("name")) return "lesson-02-02-variable-names";
  if (lower.includes("type") && (lower.includes("conv") || lower.includes("cast"))) {
    return "lesson-02-04-type-conversion";
  }
  if (lower.includes("type")) return "lesson-02-03-python-data-types";
  if (lower.includes("variable")) return "lesson-02-01-creating-variables";
  if (lower.includes("compar")) return "lesson-03-01-comparison-operators";
  if (lower.includes("logic") || lower.includes("and") || lower.includes("boolean")) {
    return "lesson-03-02-logical-operators";
  }
  if (lower.includes("f-string") || lower.includes("fstring") || lower.includes("format")) {
    return "lesson-03-03-fstrings";
  }
  if (lower.includes("elif") || lower.includes("else")) return "lesson-04-02-else-and-elif";
  if (lower.includes("if")) return "lesson-04-01-the-if-statement";
  if (lower.includes("while")) return "lesson-05-01-while-loops";
  if (lower.includes("break") || lower.includes("continue")) return "lesson-05-03-break-and-continue";
  if (lower.includes("for") || lower.includes("range")) return "lesson-05-02-for-loops-and-range";
  if (lower.includes("dict")) return "lesson-06-04-python-dictionaries";
  if (lower.includes("method") || lower.includes("append")) return "lesson-06-02-list-methods";
  if (lower.includes("loop") && lower.includes("list")) return "lesson-06-03-looping-through-lists";
  if (lower.includes("list")) return "lesson-06-01-python-lists";
  if (lower.includes("scope")) return "lesson-07-04-variable-scope";
  if (lower.includes("return")) return "lesson-07-03-returning-values";
  if (lower.includes("param") || lower.includes("arg")) return "lesson-07-02-parameters-and-arguments";
  if (lower.includes("func")) return "lesson-07-01-creating-functions";
  return "lesson-01-01-what-is-python";
}

export function getQuestionSignature(q: Pick<DynamicQuizQuestion, "question" | "codeSnippet">): string {
  return `${q.question.trim()}|${(q.codeSnippet || "").trim()}`;
}

/**
 * Generates up to `targetCount` (default 100+) unique, non-repeating procedural questions
 * for any curriculum lesson ID.
 */
export function generateTopicPool(
  lessonId: string,
  topicTitle: string,
  moduleMeta?: { id?: string; title?: string },
  targetCount = 100,
  preferredDifficulty?: DifficultyLevel
): DynamicQuizQuestion[] {
  const bankKey = resolveBankKey(lessonId, topicTitle);
  const templates = LESSON_TEMPLATES[bankKey] || LESSON_TEMPLATES["lesson-01-01-what-is-python"];

  const results: DynamicQuizQuestion[] = [];
  const seen = new Set<string>();
  const perTemplateSeed = new Array<number>(templates.length).fill(0);

  const maxAttempts = Math.max(targetCount * 20, 2400);

  for (let attempt = 0; attempt < maxAttempts && results.length < targetCount; attempt++) {
    const templateIdx = attempt % templates.length;
    const variantSeed = perTemplateSeed[templateIdx]++;
    const fn = templates[templateIdx];

    const draft = fn(variantSeed);
    const sig = `${draft.question.trim()}|${(draft.codeSnippet || "").trim()}`;
    if (seen.has(sig)) continue;

    // Optional soft difficulty alignment on first half of attempts
    if (
      preferredDifficulty &&
      attempt < targetCount * 3 &&
      draft.difficulty !== preferredDifficulty
    ) {
      continue;
    }

    seen.add(sig);
    results.push(
      finalizeDraft(draft, lessonId, topicTitle, moduleMeta, results.length)
    );
  }

  return results;
}

/**
 * Picks a single fresh procedural question for a lesson, avoiding any signatures in `excludeSignatures`.
 */
export function pickFreshTopicQuestion(
  lessonId: string,
  topicTitle: string,
  moduleMeta?: { id?: string; title?: string },
  excludeSignatures?: Set<string>,
  preferredDifficulty?: DifficultyLevel
): DynamicQuizQuestion {
  const bankKey = resolveBankKey(lessonId, topicTitle);
  const templates = LESSON_TEMPLATES[bankKey] || LESSON_TEMPLATES["lesson-01-01-what-is-python"];

  const startTemplate = Math.floor(Math.random() * templates.length);
  const baseSeed = Math.floor(Math.random() * 180);

  for (let attempt = 0; attempt < 300; attempt++) {
    const fn = templates[(startTemplate + attempt) % templates.length];
    const seed = (baseSeed + Math.floor(attempt / templates.length)) % 200;
    const draft = fn(seed);
    const sig = `${draft.question.trim()}|${(draft.codeSnippet || "").trim()}`;

    if (excludeSignatures && excludeSignatures.has(sig) && attempt < 260) {
      continue;
    }
    if (preferredDifficulty && attempt < 40 && draft.difficulty !== preferredDifficulty) {
      continue;
    }
    return finalizeDraft(draft, lessonId, topicTitle, moduleMeta, attempt);
  }

  const draft = templates[startTemplate](baseSeed);
  return finalizeDraft(draft, lessonId, topicTitle, moduleMeta, 0);
}

export const SUPPORTED_QUIZ_TOPIC_IDS = Object.keys(LESSON_TEMPLATES);
