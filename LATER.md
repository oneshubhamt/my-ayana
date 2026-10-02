# Later

Ideas to come back to, kept here so they aren't lost. None of this has been audited or designed yet; each item starts with a look at what Ayana already does.

## Reminders and to-dos

- Look at reminders as a whole: how a plan's reminder is set, when and where it shows, whether it reaches you when the app is closed, and how to-dos with a due time remind you (today they don't carry a reminder of their own).
- Decide whether reminders should be a module of their own (a reminder on anything: a plan, a to-do, money to pay, a document's expiry) or stay a detail of plans.
- Snoozing, repeating reminders, and a reminder for a time with no plan ("remind me at 6 to call home").

## Days as a calendar

- Make Days work like a calendar people already know (Google Calendar is the reference): day, several-day and month views; moving a plan by dragging it to another time or day; resizing a plan to change how long it lasts; plans that repeat.
- Plans with an end time, not only a start, and how overlapping plans sit side by side.
- A **+** inside Days (and on a day) to add a plan, a to-do, a reminder or money to pay at that day and time, alongside the + bar. Work out what each of those asks for and keep it to one step where possible.
- Seeing other journeys' plans, or the days before and after a journey, when they matter.
- Whatever else a calendar does that a traveller would miss: invitations and people in plans, places with directions, time zones when a plan crosses one.

## The + bar's surface

- The kind chips have grown from seven to nine and the row now scrolls. Find a calmer way to offer every kind without a longer row.
- Much of what the bar can do (questions, jumps, new kinds, acting on what's kept) is invisible unless you read the guide, so many people will never find it. Find a quiet way for the bar to show what it can do, where and when it's useful.

## The + bar's reader

- **The journey's phase as a prior.** Small, visible cost shifts by where a journey stands: things to pack are likelier before leaving, spending and plans while away, the journal once home.

## What the + bar's test lines show the app can't do yet

From the lines in `qa/reference/labelled.json` (their `gaps`). The reader can only read what the app can keep:

- **People's contact details**: a phone number or email kept with a person ("Chandravati 8376995692", "Sunil sunil@email.com").
- **Habit cadences** beyond daily and weekly: every alternate day, twice a week, weekends.
- **A habit missed**: "I couldn't go on my run today" marks the day missed, not only done.
- **Budgets with a scope**: for a day ("total budget for today 10,000"), for one kind of spending ("spend 4000 on travel"), a limit ("can't spend more than 80k today"), and changing the budget by a share ("increase it by 50%").
- **Plans said in the negative**: "I won't be able to visit the museum on the 14th" cancels or offers to cancel; "deferring the meeting with Ankit" puts it off.
- **To-dos due on arrival** somewhere, not at a time: "call Sujan once I reach Hyderabad".
- **Things lost and found**: "lost keys", "found keys".
- **Links between records**, shown where they are kept: a plan with its people and place, a journal line with the people, places, goals and habits it mentions, a thing with what it cost.
- **Lines in Hindi written in Latin letters** ("kal subah 6 baje nikalna hai").

