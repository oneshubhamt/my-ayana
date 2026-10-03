import type { Feature } from "./costs";

/**
 * The cost table's learned values and the fitted temperature, written by `node qa/learn.mjs --write`
 * from the 1026 tuned and records labelled lines (never the held-out ones), each read before and after the
 * word meanings load: maximum likelihood with each weight pulled back toward its hand-set value
 * (strength 0.001, chosen by 5-fold cross-validation), then temperature scaling on the
 * out-of-fold probabilities (kept only if it lowers their surprise by a percent). Only weights that moved
 * from their hand-set value are listed.
 */
export const LEARNED: { readonly weights: Readonly<Partial<Record<Feature, number>>>; readonly temperature?: number } = {
    weights: {
        "frame.thing": 1.56, // 0.5 by hand
        "object": 0.71, // 0.6 by hand
        "frame.document": 0.22, // 0.3 by hand
        "thing.pack": 0, // 0.1 by hand
        "thing.listed": 0.75, // 0.5 by hand
        "thing.known": 0.9, // 0.2 by hand
        "thing.judged": 2.45, // 3 by hand
        "note.judged": 0.87, // 0.1 by hand
        "plan.judged": 0.57, // 1 by hand
        "thing.buy": 0.53, // 0.6 by hand
        "thing.bought": 0.1, // 0.2 by hand
        "thing.function": 0.01, // 0.5 by hand
        "thing.clause": 0.18, // 1 by hand
        "thing.verb": 1.34, // 1.5 by hand
        "frame.note": 2.89, // 3.5 by hand
        "note.word": 0.78, // 0.6 by hand
        "note.number": 1.14, // 0.5 by hand
        "note.marked": 1.08, // 0.1 by hand
        "note.shape": 0.54, // 0.2 by hand
        "question.first": 2.94, // 2.5 by hand
        "frame.event": 0.89, // 0.6 by hand
        "event.going": 0, // 0.2 by hand
        "event.told": 1.95, // 1 by hand
        "event.copula": 0.73, // 0.6 by hand
        "event.negated": 3.83, // 3 by hand
        "frame.task": 0.76, // 0.3 by hand
        "task.lead": 0, // 0.2 by hand
        "task.going": 1.27, // 0.8 by hand
        "task.clock": 0.61, // 0.4 by hand
        "task.told": 1.28, // 1 by hand
        "task.negated": 3.67, // 3 by hand
        "task.buy": 0.59, // 0.5 by hand
        "lead.late": 0.42, // 1.2 by hand
        "frame.before": 0, // 0.2 by hand
        "frame.expense": 0.34, // 0.3 by hand
        "frame.pay": 0, // 0.3 by hand
        "expense.pay": 0, // 0.2 by hand
        "expense.spent": 0, // 0.2 by hand
        "expense.ahead": 0.51, // 0.5 by hand
        "expense.clock": 1.26, // 0.8 by hand
        "expense.bought": 0.46, // 0.3 by hand
        "expense.past": 0, // 0.4 by hand
        "frame.person": 0.08, // 0.3 by hand
        "person.hour": 0.56, // 0.6 by hand
        "mark.list": 0.68, // 0.6 by hand
        "frame.hope": 0.21, // 0.3 by hand
    },
};
