import { describe, expect, it } from "vitest";
import questions from "@/src/content/generated/questions.json";
import days from "@/src/content/generated/study-days.json";
import { calculateReadiness, detectQuestionIssues, recoverMissedDays, remediationFor, scheduleFlashcard, scoreAnswer, selectDailyQuestions, similarity } from "@/src/lib/engine";
import { EMPTY_STATE } from "@/src/lib/storage";
import type { Question, StudyDay } from "@/src/lib/types";

describe("learning engine",()=>{
  it("scores single and multiple-select answers exactly",()=>{const single=(questions as Question[]).find((q)=>!q.multipleSelect)!;const multi=(questions as Question[]).find((q)=>q.multipleSelect)!;expect(scoreAnswer(single,single.correctAnswerIds)).toBe(true);expect(scoreAnswer(single,[])).toBe(false);expect(scoreAnswer(multi,multi.correctAnswerIds)).toBe(true);expect(scoreAnswer(multi,multi.correctAnswerIds.slice(0,1))).toBe(false)});
  it("schedules difficult cards sooner than known cards",()=>{const known=scheduleFlashcard(undefined,"known",new Date("2026-08-05"));const hard=scheduleFlashcard(undefined,"difficult",new Date("2026-08-05"));expect(known.intervalDays).toBeGreaterThan(hard.intervalDays);expect(hard.dueDate).toBe("2026-08-06")});
  it("protects essential recovery and assessment days",()=>{const r=recoverMissedDays(days as StudyDay[],[],10,120);expect(r.carryForwardLessonIds.length).toBeGreaterThan(0);expect(r.protectedDays).toContain(7);expect(r.message).toContain("carries")});
  it("does not call completion alone exam ready",()=>{const r=calculateReadiness({...EMPTY_STATE,completedLessons:Array.from({length:48},(_,i)=>`l${i}`)});expect(r.level).not.toBe("Strong practice readiness");expect(r.gates.mockPerformance).toBe(false)});
  it("builds targeted modifier remediation",()=>{expect(remediationFor("Modifier error","Modifiers").assignments.join(" ")).toMatch(/Decision tree/)});
  it("selects a mixed personalized queue",()=>{const selected=selectDailyQuestions(questions as Question[],["Modifiers"],["Anatomy"],["ICD-10-CM"],20);expect(selected).toHaveLength(20);expect(selected.some((q)=>q.domain==="Modifiers")).toBe(true)});
  it("normalizes numbers for similarity and detects exact duplicates",()=>{expect(similarity("Patient age 40 needs a code","Patient age 55 needs a code")).toBe(1);const q=(questions as Question[])[0];const result=detectQuestionIssues([q,{...q,id:"duplicate"}]);expect(result.flags.some((f)=>f.issue==="Exact duplicate")).toBe(true)});
});
