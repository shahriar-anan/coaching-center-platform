import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { McqQuestion, reviewOutcome, type OptionLabels } from "@/components/student/sitting/mcq-question";
import type { SittingQuestion } from "@/lib/api/exam/sitting";

const labels: OptionLabels = {
  selected: "Selected",
  yourAnswer: "Your answer",
  correct: "Answer key",
  explanation: "Explanation",
  selectAll: "Select all that apply.",
  confirm: "Confirm this answer",
  final: "Final: this answer cannot be changed.",
  correctAnswer: "Correct answer",
  outcomeCorrect: "Correct",
  outcomeWrong: "Wrong",
  outcomeSkipped: "Not answered",
};

const LETTERS = ["A", "B", "C"] as const;

const single: SittingQuestion = {
  id: "q1",
  stem: "What is 2 + 2?",
  marks: 1,
  multipleAnswer: false,
  explanation: "Two plus two is four.\nSo the answer is B.",
  options: [
    { id: "a", text: "3", correct: false, selected: null },
    { id: "b", text: "4", correct: true, selected: null },
    { id: "c", text: "5", correct: false, selected: null },
  ],
};

const multi: SittingQuestion = {
  id: "q2",
  stem: "Which are prime?",
  marks: 1,
  multipleAnswer: true,
  explanation: "2 and 3 are prime.",
  options: [
    { id: "a", text: "2", correct: true, selected: null },
    { id: "b", text: "3", correct: true, selected: null },
    { id: "c", text: "4", correct: false, selected: null },
  ],
};

type Overrides = {
  question?: SittingQuestion;
  picked?: string[];
  reviewing?: boolean;
  labels?: OptionLabels;
};

function review({ question = single, picked = [], reviewing = true, labels: given = labels }: Overrides = {}) {
  return render(
    <McqQuestion
      question={question}
      index={1}
      selectedOptionIds={picked}
      paperLanguage="EN"
      editable={false}
      reviewing={reviewing}
      labels={given}
      questionLabel="Question 1"
      letters={LETTERS}
      onPick={() => undefined}
    />,
  );
}

describe("reviewOutcome", () => {
  it("is right only when the picks are exactly the correct options", () => {
    expect(reviewOutcome(multi.options, ["a", "b"])).toBe("correct");
    expect(reviewOutcome(multi.options, ["a"])).toBe("wrong");
    expect(reviewOutcome(multi.options, ["a", "b", "c"])).toBe("wrong");
    expect(reviewOutcome(multi.options, [])).toBe("skipped");
  });
});

describe("MCQ explanation panel", () => {
  it("shows the right answer, a Correct pill, and the explanation with its line breaks", () => {
    review({ picked: ["b"] });
    expect(screen.getByText("Correct")).toBeInTheDocument();
    expect(screen.getByText(/Correct answer:/).closest("p")).toHaveTextContent("Correct answer: B. 4");
    const text = screen.getByText(/Two plus two is four/);
    expect(text).toHaveClass("whitespace-pre-line");
    expect(text).toHaveClass("leading-relaxed");
    expect(screen.getByText("Explanation")).toBeInTheDocument();
  });

  it("shows a Wrong pill for a wrong choice and still names the right answer", () => {
    review({ picked: ["a"] });
    expect(screen.getByText("Wrong")).toBeInTheDocument();
    expect(screen.getByText(/Correct answer:/).closest("p")).toHaveTextContent("Correct answer: B. 4");
  });

  it("shows Not answered when nothing was picked", () => {
    review({ picked: [] });
    expect(screen.getByText("Not answered")).toBeInTheDocument();
  });

  it("lists every correct letter for a multi-answer question, and marks a partly right answer wrong", () => {
    review({ question: multi, picked: ["a"] });
    expect(screen.getByText("Wrong")).toBeInTheDocument();
    expect(screen.getByText(/Correct answer:/).closest("p")).toHaveTextContent("Correct answer: A. 2 · B. 3");
  });

  it("a fully right multi-answer question shows Correct", () => {
    review({ question: multi, picked: ["a", "b"] });
    expect(screen.getByText("Correct")).toBeInTheDocument();
  });

  it("shows the answer line without an explanation heading when there is no explanation text", () => {
    review({ question: { ...single, explanation: null }, picked: ["b"] });
    expect(screen.getByText(/Correct answer:/)).toBeInTheDocument();
    expect(screen.queryByText("Explanation")).toBeNull();
  });

  it("shows no panel while the answers are withheld", () => {
    const withheld: SittingQuestion = {
      ...single,
      explanation: null,
      options: single.options.map((option) => ({ ...option, correct: null })),
    };
    review({ question: withheld, picked: ["b"] });
    expect(screen.queryByText(/Correct answer:/)).toBeNull();
    expect(screen.queryByText("Correct")).toBeNull();
    expect(screen.queryByText("Explanation")).toBeNull();
  });

  it("shows no panel before review", () => {
    review({ picked: ["b"], reviewing: false });
    expect(screen.queryByText("Explanation")).toBeNull();
    expect(screen.queryByText(/Correct answer:/)).toBeNull();
  });

  it("without the new labels it still shows the explanation, with no pill and no answer line", () => {
    const base: OptionLabels = {
      selected: "Selected",
      yourAnswer: "Your answer",
      correct: "Answer key",
      explanation: "Explanation",
      selectAll: "Select all that apply.",
      confirm: "Confirm this answer",
      final: "Final: this answer cannot be changed.",
    };
    review({ picked: ["b"], labels: base });
    expect(screen.getByText(/Two plus two is four/)).toBeInTheDocument();
    expect(screen.queryByText("Correct")).toBeNull();
    expect(screen.queryByText(/Correct answer:/)).toBeNull();
  });
});
