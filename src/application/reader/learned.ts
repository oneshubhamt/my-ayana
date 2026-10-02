import type { Feature } from "./costs";

/**
 * The cost table's learned values and the fitted temperature, written by `node qa/learn.mjs --write`
 * from the 964 tuned and records labelled lines (never the held-out ones), each read before and after the
 * word meanings load: maximum likelihood with each weight pulled back toward its hand-set value
 * (strength 0.001, chosen by 5-fold cross-validation), then temperature scaling on the
 * out-of-fold probabilities (kept only if it lowers their surprise by a percent). Only weights that moved
 * from their hand-set value are listed.
 */
export const LEARNED: { readonly weights: Readonly<Partial<Record<Feature, number>>>; readonly temperature?: number } = {
    weights: {
        "frame.thing": 1.5, // 0.5 by hand
        "object": 0.75, // 0.6 by hand
        "frame.document": 0.23, // 0.3 by hand
        "thing.pack": 0, // 0.1 by hand
        "thing.listed": 0.8, // 0.5 by hand
        "thing.known": 0.95, // 0.2 by hand
        "thing.judged": 2.42, // 3 by hand
        "note.judged": 0.8, // 0.1 by hand
        "plan.judged": 0.76, // 1 by hand
        "thing.buy": 0.52, // 0.6 by hand
        "thing.bought": 0.09, // 0.2 by hand
        "thing.function": 0, // 0.5 by hand
        "thing.clause": 0.23, // 1 by hand
        "thing.verb": 1.48, // 1.5 by hand
        "frame.note": 2.98, // 3.5 by hand
        "note.word": 0.79, // 0.6 by hand
        "note.number": 1.15, // 0.5 by hand
        "note.marked": 0.82, // 0.1 by hand
        "note.shape": 0.5, // 0.2 by hand
        "question.first": 2.96, // 2.5 by hand
        "frame.event": 0.89, // 0.6 by hand
        "event.going": 0, // 0.2 by hand
        "event.told": 2.13, // 1 by hand
        "event.copula": 0.47, // 0.6 by hand
        "event.negated": 3.68, // 3 by hand
        "frame.task": 0.74, // 0.3 by hand
        "task.lead": 0, // 0.2 by hand
        "task.going": 1.22, // 0.8 by hand
        "task.clock": 0.56, // 0.4 by hand
        "task.told": 1.27, // 1 by hand
        "task.negated": 3.65, // 3 by hand
        "task.buy": 0.65, // 0.5 by hand
        "task.span": 2.03, // 2 by hand
        "lead.late": 0.5, // 1.2 by hand
        "frame.before": 0.06, // 0.2 by hand
        "frame.expense": 0.52, // 0.3 by hand
        "frame.pay": 0, // 0.3 by hand
        "expense.pay": 0, // 0.2 by hand
        "expense.spent": 0, // 0.2 by hand
        "expense.ahead": 0.63, // 0.5 by hand
        "expense.clock": 1.22, // 0.8 by hand
        "expense.bought": 0.51, // 0.3 by hand
        "expense.past": 0, // 0.4 by hand
        "frame.person": 0, // 0.3 by hand
        "person.number": 1.99, // 2 by hand
        "person.hour": 0.56, // 0.6 by hand
        "mark.list": 0.53, // 0.6 by hand
        "frame.hope": 0.2, // 0.3 by hand
    },
};
