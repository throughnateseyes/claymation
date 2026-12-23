# Directing: plan every cut, then hold the film to the plan

A film works when each cut has one job. Write the job down before you frame anything, let the computer check the footage
against it, and fix what it finds. Use your strongest model for this step: it is judgement, not typing.

## 1. The plan

At the end of `scene()`, after `stage.film([...])`, one line per cut, in the order of the film:

```js
stage.plan([
  { who: kid, does: 'runs in with the mug', at: 1.4, why: 'someone wants something' },
  { who: kid, does: 'holds it out', at: 5.2, react: gran, why: 'the offer' },
  { who: gran, does: 'takes it', at: 7.0, react: kid, eye: mug, why: 'the turn: she says yes' },
  { who: [kid, gran], does: 'hug', at: 10.5, why: 'the payoff' },
  null,                                                    // a cut with no acting: a wide, the desk
]);
```

| Field | Is |
|---|---|
| `who` | who acts: a character or thing, or a list if they do it together |
| `does` | the one thing that happens, in under six words. If it needs an "and", it is two cuts |
| `at` | the second of the film the action lands: the hand closes, the hug meets |
| `react` | who answers it, just after. A cut without a reaction is only movement |
| `eye` | what the viewer should look at, if that is not `who`: the thing being given |
| `why` | what the cut does for the story. If two cuts have the same `why`, drop one |

**Before you write it,** say the film in one sentence: *someone wants ___, but ___, so ___*. Then:

- One star. One thing at a time moves; everyone else holds or watches.
- **Set up, act, react.** The action lands in the middle of its cut, not on the edge: at least half a second to see it coming,
  and most of a second after it, which is where the feeling is.
- Cut wider for where, closer for what, closest for how it feels. Change the size or the angle by a lot, or do not cut.
- Keep people on the same side of the frame from cut to cut. If the kid is on the left, the kid stays on the left.
- The first half second already moves, and shows a face or the star.

## 2. Check it

```
node capture.mjs my-scene direct --size reel      # the size it will be posted at: framing is judged for that shape
```

It saves one picture, `director-reel.jpg`: a row for each planned cut, **before, on and after** the action, labelled with what
should be happening. It prints a verdict for each:

```
cut 2 offer       OK    "kid" holds it out at 5.2 s
cut 3 takes       FIX   "gran" is 46% hidden at the action, by "kid"
cut 3 takes       TRY   frame(stage, [gran, kid], { from: 60, height: 10, fill: 0.7 }): nobody hidden, both faces seen
cut 4 hug         FIX   the cut ends 0.2 s after the action: hold it to 11.3 s, or land it sooner
```

| It checks | Because |
|---|---|
| the actor, the thing and the reactor are in frame, big enough, not hidden | a stranger has one look |
| faces are turned to the lens at the moment that matters | clay acts with its face |
| something really happens at `at`, and nothing happens too near a cut | a missed beat is a dead shot |
| the reactor moves or changes face after the action, not before | cause, then effect |
| nothing else on screen moves more than the actor | the eye goes to what moves |
| neighbouring cuts differ in size or angle, and nobody jumps across the frame | else it looks like a mistake |
| the opening moves in its first half second | that is the thumbnail and the hook |

`TRY` is a camera it has already tested. For a cut that is hidden, turned away or too small it tries 24 angles round the people in the plan
and prints the best one. Its numbers are for the moment of the action: look at the whole cut before you keep it.

## 3. Fix it, up to three rounds

Fix every `FIX`, the first cut first, and run `direct` again. Change one thing for each: the camera, then the blocking (where they stand),
then the timing. After three rounds, keep what is left only if you can say why, and tell the user in one line.

Then **look at the picture yourself.** The numbers find what is broken, not what is dull. For each row ask:

- With the label covered, could you say what happens?
- Is the middle picture the strongest of the three? If the last is better, the action lands too late for the cut.
- Would the film make sense with this cut left out? Then leave it out.

**A second director.** If you can start a subagent, give it `director.md`, which `direct` saves beside the picture: the plan and the
picture, and nothing of your code. It answers which cuts do their job. This is not `review`: that one is a stranger who must
guess the subject; this one knows the plan and judges whether the footage delivers it.
