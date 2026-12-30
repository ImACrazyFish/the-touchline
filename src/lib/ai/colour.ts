import { surname } from "../stats-desk";
import type { Save } from "../types";
import { storyCast, type Picker } from "./story-craft";

// Invented colour for the built-in writer: scenes, quotes and voices to put around the facts.
// Nothing here may contradict a save: no numbers, minutes, order of goals, cards or injuries.
// The manager is never "he" or "she", because the save doesn't say.

export type Mood = "good" | "bad" | "mixed";

export interface Colour {
  pick: Picker;
  club: string;
  /** The manager's surname. */
  mgr: string;
  save: Save;
}

export const colourFor = (save: Save, pick: Picker): Colour => ({ pick, club: save.clubName, mgr: surname(save.managerName), save });

// ---- Matches ---------------------------------------------------------------------------------

/** A picture of the aftermath, with the central player in it when there is one. */
export function matchScene(c: Colour, mood: Mood, opp: string, player?: string): string {
  const { pick, mgr, club } = c;
  const p = player ? surname(player) : null;
  const kit = storyCast(c.save).kit;
  if (mood === "good") return pick([
    `Long after the final whistle the dressing room door was still shaking. Somebody had turned the music up, somebody else had turned it up again, and ${p ?? "the captain"} sat in the middle of it with a towel over his head, laughing at nothing in particular.`,
    `${mgr} did not run onto the pitch. There was a clenched fist, held low where only the bench could see it, and then a long walk to shake every hand in a ${club} shirt.`,
    `${kit}, who has folded this club's shirts for longer than most of the squad have been alive, was the last to leave the touchline. "I don't watch, normally," came the confession. "I listen. You can hear it when they believe."`,
    `The players had agreed something in the week, away from the coaches, and nobody would say exactly what. "It stays in the room," one of them said, grinning. Whatever it was, ${opp} ran straight into it.`,
    ...(p ? [
      `${p} stayed out there when the others had gone in, socks rolled down, looking up at the emptying stand as if trying to memorise it.`,
      `There is a photograph from the final whistle that will end up on a wall somewhere: ${p} on his knees, eyes shut, and three team-mates arriving at speed.`,
      `On Thursday ${p} had stayed behind after training until the floodlights were switched off on him. By the final whistle everybody understood why.`,
    ] : []),
  ]);
  if (mood === "bad") return pick([
    `Nobody spoke for a while. The boots came off, the tape came off, and the only sound in the ${club} dressing room was the ${opp} party coming through the wall.`,
    `${mgr} stood on the touchline for a full minute after the whistle, arms folded, looking at a patch of grass as though it had said something.`,
    `The ${club} players went over to their supporters slowly, in ones and twos, not sure what they would get. They got silence, which was worse.`,
    `The door stayed shut for the best part of an hour. When it opened, the first man out kept his eyes on the floor and his bag on the wrong shoulder.`,
    `${kit} was picking shirts off the dressing room floor one at a time. "You don't say anything on days like this," was all the advice on offer. "You just make sure the kit's clean on Monday."`,
    `A water bottle went first, then a shin pad. One senior player had something to say to the group and, by all accounts, said it standing up.`,
  ]);
  return pick([
    `At the final whistle half the ${club} players sank to their haunches and the other half looked at the bench, as if somebody there might tell them how to feel about it.`,
    `${mgr} and the ${opp} bench shook hands without quite looking at each other. Both sides thought they had been robbed of something. Both may have been right.`,
    `Two ${club} players were still arguing about it as they went down the tunnel, hands going, neither listening. It was not hostile. It was two men who both thought they should have won.`,
    `There was applause at the end, the polite kind, the kind that is really a question.`,
    `${kit} summed up the mood while collecting the bibs: "Ask me on Monday if that was a good one. I honestly couldn't tell you."`,
  ]);
}

/** How the goals looked. No minutes and no order: the save doesn't have them. */
export function goalScene(c: Colour, name: string, goals: number, ours: boolean): string {
  const p = surname(name);
  if (goals >= 3) return c.pick([
    `Each of ${p}'s goals had its own character: one struck clean, one stolen, one pure stubbornness. By the last of them the defenders had stopped pointing at each other and started looking at the clock.`,
    `${p} played as if everybody else had been told a different kick-off time. He was early to everything, and the match ball left the ground under his arm, wrapped in his shirt.`,
  ]);
  if (goals === 2) return c.pick([
    `One of ${p}'s goals was all timing, a run nobody tracked and a finish he barely seemed to look at. The other was all appetite, a ball he had no right to reach and refused to leave alone.`,
    `${p} scored the kind a coach draws on a whiteboard and the kind no coach would dare to. After the second he simply stood still and let the others come to him.`,
  ]);
  return ours ? c.pick([
    `${p}'s goal had been coming to him all week in training: the little check of the shoulder, the half-yard, the finish low and hard before the goalkeeper had set himself.`,
    `When the chance came to ${p}, he did not snatch at it. He took one touch to kill the ball and another to bury it, and was already running before it hit the net.`,
    `${p} got to the ball because he wanted it more than the man marking him, which is not the sort of thing that shows up in an analyst's report but was plain to everybody in the ground.`,
    `It was not a pretty goal from ${p}. It came off a shin, or a knee, or pure will, and he celebrated it as if it were the best he had ever scored.`,
    `The move for ${p}'s goal was quick and brave, three passes through a gap that was closing, and the finish did it justice.`,
    `${p} had been told to stay wide of his marker and wait. He waited, the space opened, and he put it away like a man posting a letter.`,
  ]) : c.pick([
    `${p}'s goal will be shown to the ${c.club} defenders more than once this week. Three of them looked at him. None of them went to him.`,
    `${p} found the one pocket of space ${c.mgr} had spent the week warning about, and he did not need asking twice.`,
    `For ${p}'s goal everybody in a ${c.club} shirt seemed to be waiting for somebody else to make the tackle. Nobody made it.`,
  ]);
}

export function goalless(c: Colour, opp: string): string {
  return c.pick([
    `The best chances were the kind that live in the memory only because they did not go in: a header that brushed the outside of the net, a ball that rolled along the line of temptation and out the other side.`,
    `${opp} defended as though they had taken it personally, and every ${c.club} attack seemed to need one more pass than there was room for.`,
  ]);
}

/** The central player, in his own invented words. */
export function playerQuote(c: Colour, name: string, mood: Mood): string {
  const p = surname(name);
  const { mgr } = c;
  if (mood === "good") return c.pick([
    `"I'd had a few messages in the week telling me I was finished," ${p} said, not smiling. "I've saved them. I might send some replies tonight."`,
    `"My dad rang me this morning and said, just enjoy it for once," said ${p}. "So I tried. I should probably listen to him more."`,
    `"The manager said something to me before we went out," said ${p}. "I'm not telling you what. But I was going to run through a wall after that."`,
    `"I was so angry with myself after training on Friday that I couldn't sleep," ${p} admitted. "I slept in the spare room so I wouldn't keep the house awake. Tonight I'll sleep."`,
    `"People see the ninety minutes," said ${p}. "They don't see him in there, and him, dragging the rest of us through it every day. I just get my picture taken."`,
    `"I don't really remember it," said ${p} of the moment that mattered. "I remember the noise. Then somebody's elbow in my ear."`,
    `"We had words in the dressing room on Tuesday. Proper words," ${p} revealed. "It needed saying. Look at us now."`,
    `"I told the lads on the bus I had a feeling," said ${p}. "I say it every week, to be fair. One day you're right."`,
  ]);
  if (mood === "bad") return c.pick([
    `"There's nothing I can say that anybody at home wants to hear," said ${p}. "So I'll say sorry, and I'll be in early tomorrow."`,
    `"We talked all week about one thing," said ${p}, "and then we didn't do it. That's on us. Not the coaches. Us."`,
    `"I looked round at one point and saw heads going down," ${p} said quietly. "That hurt me more than the score."`,
    `${p} stopped, thought about it, and gave the most honest answer of the day. "I'm sick of being told we played some nice stuff," he said. "I'd rather be horrible and win."`,
    `"Ask me in a week," said ${p}. "If you ask me now I'll say something about somebody I have to sit next to on Monday."`,
    `"Some of us need to look at ourselves," said ${p}, and he did not lower his voice, even with team-mates in earshot.`,
  ]);
  return c.pick([
    `"I can't decide whether to be proud or furious," said ${p}. "Give me until dinner."`,
    `"${mgr} has just asked us who in here is happy with that," said ${p}. "Nobody put a hand up. That's a good sign, I think."`,
    `"We're close to something, and I know everybody says that," said ${p}. "But you feel it in training. It's right there."`,
    `"If we'd wanted it a bit more in one or two moments, we'd be having a different chat," said ${p}. "I include myself in that."`,
    `"I've had wins that felt worse," said ${p}, "and I've had draws that felt a lot better. Write that down and make sense of it for me."`,
  ]);
}

export function managerQuote(c: Colour, mood: Mood, opp?: string): string {
  const { pick, mgr } = c;
  const them = opp ?? "the others";
  if (mood === "good") return pick([
    `${mgr} was in no mood to float away on it. "They'll tell each other how good they were tonight, and they should," the manager said. "Tomorrow I'll show them the three things that would have lost it."`,
    `"I left somebody out this week and he didn't speak to me for two days," ${mgr} said. "Then he was the first one up off the bench at the end. That's what I'll remember."`,
    `"I heard what was said about us before this one," said ${mgr}. "I didn't need a team talk. I read it out to them."`,
    `Asked what had been different, ${mgr} took a while. "We stopped being polite," came the answer.`,
    `"I've got a group that argues with me now," said ${mgr}. "In the summer they just nodded. I prefer this."`,
    `"Enjoy it, go home, be nice to your families," was the message from ${mgr} to the players. "Then come back and be nasty again."`,
    `"I changed my mind about the plan on the morning of the match," ${mgr} confessed. "My staff thought I'd lost it. One of them owes me dinner."`,
    `${mgr} wanted to talk about the players nobody else would mention. "You'll all write about the goals," said the manager. "Watch the run that made the space. He did that all day, and he won't get a line in your paper. Well, now he has."`,
  ]);
  if (mood === "bad") return pick([
    `${mgr} did not look for shelter. "I picked them, I sent them out, I told them what to do," said the manager. "Start with me."`,
    `"I didn't recognise us," said ${mgr}. "I've told them that. I've told them a few other things too, and those will stay in there."`,
    `"There are places in this team that people think belong to them," said ${mgr}. "They don't." It was said calmly, which made it land harder.`,
    `"${them === "the others" ? "They" : them} wanted the ugly parts of the game more than we did," said ${mgr}. "I can coach a lot of things. I shouldn't have to coach that."`,
    `Was the dressing room still behind the manager? ${mgr} held the reporter's eye. "Go and ask them," came the reply. "I'll wait here."`,
    `"I'll drive home, I'll watch it again, I'll hate it again," said ${mgr}. "Then I'll fix it. That's the job."`,
    `"I'm not going to protect anybody tonight," said ${mgr}, and for once the press officer did not step in.`,
  ]);
  return pick([
    `"If you'd offered it to me beforehand I'd have been insulted," said ${mgr}. "Now I'm sort of grateful. That tells you what kind of day it was."`,
    `"We were brave in the wrong places," was the verdict from ${mgr}, "and careful in the wrong places too."`,
    `${mgr} had seen enough to be encouraged and enough to be annoyed. "I want them to be as cross as I am," said the manager. "Half of them are. I'm working on the rest."`,
    `"I told them I'm not angry," said ${mgr}. "They looked more worried than if I'd shouted."`,
    `"There's a team in there," said ${mgr}, nodding at the dressing room door. "Some days I see all of it. Today I saw it in flashes."`,
  ]);
}

export function opponentVoice(c: Colour, opp: string, mood: Mood, name?: string): string {
  const who = name ? surname(name) : `one ${opp} player`;
  // `mood` is the mood at our club, so theirs is the opposite.
  if (mood === "good") return c.pick([
    `In the other dressing room the mood was bleak. "We knew exactly what they'd do," said ${who}, "and we stood there and watched them do it."`,
    `"They were in our faces from the start and we didn't like it," admitted ${who}. "I'll remember that when they come round again."`,
    `Not everybody was gracious. "They celebrated that like a cup final," muttered ${who} on the way to the bus. "Fine. We've got a calendar as well."`,
    `"Fair play to them," said ${who}, in the tone of a man who did not think it was fair at all.`,
  ]);
  if (mood === "bad") return c.pick([
    `${opp} knew what they had done. "You could see them start to blame each other," said ${who}. "Once we saw that, we knew."`,
    `"People came here to write about them," said ${who}, clearly delighted. "Sorry about that."`,
    `"We'd been told they don't like it when you get close to them," said ${who}. "So we got close to them."`,
  ]);
  return c.pick([
    `"I think they'll be happier with that than us," said ${who}. Ten yards away, a ${c.club} player was saying precisely the same thing in reverse.`,
    `"There was a bit of an edge to it," said ${who}. "A few things said. Nothing I'd repeat to my mother."`,
  ]);
}

export function derbyLine(c: Colour, opp: string, mood: Mood): string {
  return mood === "good" ? c.pick([
    `In this town people choose their seat at work according to who won this fixture. The ${opp} supporters will be eating lunch alone for a while.`,
    `Against ${opp} there is no such thing as just a win. Someone had pinned an old headline to the dressing room wall during the week. By the evening it was in the bin.`,
  ]) : mood === "bad" ? c.pick([
    `Losing is one thing. Losing to ${opp} is something you carry into the bakery, the school gate and the family dinner.`,
    `The ${opp} players took their time leaving the pitch, and made sure they took it in front of the ${c.club} end.`,
  ]) : c.pick([
    `Neither set of supporters could sing about it, so they sang about each other instead.`,
  ]);
}

// ---- Around the club ---------------------------------------------------------------------------

/** One of the club's invented regulars, who come back from story to story. */
export function localVoice(c: Colour, mood: Mood): string {
  const { fan, bar } = storyCast(c.save);
  const { pick, mgr, club } = c;
  if (mood === "good") return pick([
    `In the bar across the road, ${bar} had run out of clean glasses before the players had finished their showers. "I've ordered double for the next one," came the shout over the noise. "Don't let me down."`,
    `${fan} has had the same seat for forty years and the same complaint for most of them. Not this time. "I've got nothing to moan about," said the season-ticket holder. "I feel a bit lost, to be honest."`,
    `"I said in the summer that ${mgr} wouldn't last the season," admitted ${fan}, from the same seat as always. "I'd like that struck from the record."`,
    `${bar} keeps a scarf behind the bar that only goes up on special occasions. It went up.`,
    `Outside, ${fan} was refusing to go home. "At my age you don't leave a good one early," the veteran supporter explained. "You don't know how many you'll get."`,
  ]);
  if (mood === "bad") return pick([
    `The bar across the road was quiet enough to hear the fridge. "They come in, they have one, they go," said ${bar}. "When they stop being angry, that's when I'll worry."`,
    `"I'm not booing them. I've never booed them," said ${fan}, forty years in the same seat. "But I did look at my watch, and I've never done that either."`,
    `${fan} folded the programme in half, then in half again. "I'll be back next week," said the season-ticket holder. "It's not a choice, is it? It's a condition."`,
    `At ${bar}'s place across the road the arguments went on until closing time, about the shape, about the attitude, about ${mgr}. Nobody defended everybody.`,
  ]);
  return pick([
    `"Ask ten people in here and you'll get eleven opinions," said ${bar}, wiping down the bar across the road from the ground.`,
    `${fan}, who has watched ${club} from the same seat for forty years, was reserving judgement. "I've been fooled before," said the season-ticket holder. "I'll tell you in spring."`,
    `In the bar across the road, ${bar} had heard it argued both ways before the first round was finished. "They're either on the edge of something," was the verdict, "or just on the edge."`,
  ]);
}

/** Life inside the building over weeks rather than on one afternoon. */
export function seasonScene(c: Colour, mood: Mood): string {
  const { pick, mgr } = c;
  const { kit } = storyCast(c.save);
  if (mood === "good") return pick([
    `You notice it in small things. Players arrive earlier than they have to. The card game at the back of the bus has grown from four to nine. ${mgr}, who used to eat lunch alone with a laptop, now has to fight for a chair.`,
    `People at the training ground trace it back to one session, on a filthy morning, when ${mgr} stopped everything, sent the coaches inside and told the players to sort it out themselves. Nobody will say what was said. Everybody says it mattered.`,
    `Somebody has written a word in marker pen above the dressing room door, on the inside, where visitors never see it. The cleaners have been told to leave it. ${mgr} touches the frame on the way out, every time, and denies it.`,
    `The young players used to sit on one side of the canteen and the old ones on the other. One lunchtime a senior man picked up his tray, crossed the room and sat down without a word. ${mgr} saw it from the queue. "That was the season," the manager says now. "Right there, with the soup."`,
    `"They've started putting their own kit in the basket," said ${kit}, who measures these things in laundry. "You only get that when they like each other."`,
  ]);
  if (mood === "bad") return pick([
    `The jokes went first. Then the players stopped staying for lunch. By the time ${mgr} moved the team meeting forward an hour, everyone in the building knew it was not about the traffic.`,
    `There are two versions of the meeting that week. In one, the senior players backed ${mgr} without hesitation. In the other, there was a pause, and the pause is what people talk about.`,
    `The light in ${mgr}'s office has been the last one on, night after night. The night porter knocks at ten to ask about locking up. Lately he has stopped knocking.`,
    `"It's quiet in there," said ${kit}, nodding towards the dressing room. "I've known noisy bad teams and quiet bad teams. I'd take noisy."`,
  ]);
  return pick([
    `There is a whiteboard in ${mgr}'s office that nobody else is allowed to wipe. For weeks it has carried a single underlined word, and the players have a sweepstake on what it means.`,
    `Inside the building they disagree about what they are watching. One camp sees a young idea finding its feet. The other sees the same mistakes in a cleaner shirt. ${mgr} has heard both, and has stopped arguing with either.`,
  ]);
}

/** A player looking back over weeks or months, not over one afternoon. */
export function seasonPlayerQuote(c: Colour, name: string, mood: Mood): string {
  const p = surname(name);
  const { mgr } = c;
  if (mood === "good") return c.pick([
    `"There was a time I dreaded Mondays here," said ${p}. "Now I'm in the car before I've finished my coffee."`,
    `"I had a few messages telling me I was finished," said ${p}, not smiling. "I've saved them. One day I'll send some replies."`,
    `"We had words in the dressing room, early on. Proper words," ${p} revealed. "It needed saying. I think about that evening a lot."`,
    `"${mgr} told me I was coasting," said ${p}. "I was furious. I was also coasting."`,
  ]);
  if (mood === "bad") return c.pick([
    `"You take it home with you," said ${p}. "You sit at the table and you're not there. My family have been better about it than I have."`,
    `"We've had the meetings. We've had the meetings about the meetings," said ${p}. "At some point you've just got to win a tackle."`,
    `"I can't look people in the eye in the supermarket," said ${p}. "They're kind about it. I wish they'd shout."`,
  ]);
  return c.pick([
    `"One week I think we can beat anybody," said ${p}. "The next week I can't find a team-mate with a map."`,
    `"I'm tired of being promising," said ${p}. "Promising is what they call you before they stop calling."`,
  ]);
}

/** The town over a longer stretch, from one of the invented regulars. */
export function seasonVoice(c: Colour, mood: Mood): string {
  const { fan, bar } = storyCast(c.save);
  const { pick, mgr, club } = c;
  if (mood === "good") return pick([
    `${fan} has had the same seat for forty years and the same complaint for most of them. Lately the seat has been quiet. "I've got nothing to moan about," said the season-ticket holder. "I feel a bit lost, to be honest."`,
    `"I said ${mgr} wouldn't last the season," admitted ${fan}, forty years in the same seat. "I'd like that struck from the record."`,
    `${bar}, who runs the bar across from the ground, has started ordering double before home matches. "People stay for another one now," came the explanation. "They used to look at their watches."`,
  ]);
  if (mood === "bad") return pick([
    `"When they stop being angry, that's when I'll worry," said ${bar}, who runs the bar across from the ground. "Some of them have stopped being angry."`,
    `${fan} has not missed a home match in forty years and does not intend to start. "It's not a choice, is it?" said the season-ticket holder. "It's a condition."`,
  ]);
  return pick([
    `${fan}, who has watched ${club} from the same seat for forty years, is reserving judgement. "I've been fooled before," said the season-ticket holder. "I'll tell you when it's over."`,
    `In the bar across from the ground, ${bar} hears it argued both ways every night. "They're either on the edge of something," is the verdict, "or just on the edge."`,
  ]);
}

export function seasonQuote(c: Colour, mood: Mood): string {
  const { pick, mgr } = c;
  if (mood === "good") return pick([
    `"People ask me when I knew," said ${mgr}. "I knew when they started telling each other off and I didn't have to."`,
    `"I keep waiting for somebody to tell me it's a mistake," said ${mgr}, "and to hand it all back."`,
    `"We were laughed at in one or two places," said ${mgr}. "I wrote down which ones."`,
  ]);
  if (mood === "bad") return pick([
    `"I've lain awake with it, yes," said ${mgr}. "I'd worry about any manager who hadn't."`,
    `"I made them a promise when I came here," said ${mgr}. "I'm late with it. I haven't forgotten it."`,
    `"You can hide in this game for a while," said ${mgr}. "Then the table comes and finds you."`,
  ]);
  return pick([
    `"I'm impatient and they're young," said ${mgr}. "One of us will have to change, and I'm told it won't be me."`,
    `"Some weeks I think we're a season ahead," said ${mgr}. "Some weeks I think we're a season behind. I don't get many normal weeks."`,
  ]);
}

// ---- Transfers and injuries -----------------------------------------------------------------------

export function arrivalStory(c: Colour, player: string, from: string, loan: boolean): string[] {
  const p = surname(player);
  const { pick, mgr, club } = c;
  const { kit } = storyCast(c.save);
  return [
    pick([
      `It was settled with a phone call. ${mgr} rang ${p} late in the evening, skipped the pleasantries and talked for twenty minutes about one thing: where he would stand when ${club} had the ball. "Nobody had ever explained it to me like that," ${p} said. "I'd packed before we hung up."`,
      `${p} turned up at the training ground an hour early, in a borrowed car, with one bag. ${kit} found him sitting on the step outside the kit room. "I thought he was a delivery driver," came the admission. "I nearly had him carrying boxes."`,
      `There was another offer. Those close to ${p} say it was closer to home and simpler in every way. He took a walk, came back, and said ${club}. When a friend asked him why, he shrugged: "They were the only ones who told me what I was bad at."`,
      `${mgr} had watched him in person, in the rain, from the cheap seats, with a hood up. The notebook from that day has a single line on ${p}, underlined twice. The manager will not say what it is.`,
    ]),
    pick([
      `"I haven't come here to settle in," said ${p}. "I've come here to take somebody's place. I'll be nice about it."`,
      `"A few people at ${from} told me I was making a mistake," said ${p}. "Good people. I'd like to prove them wrong anyway."`,
      `"I walked out onto the pitch when nobody was there," said ${p}. "Just to hear what it sounds like empty. Now I want to hear the other version."`,
      `"I know what they'll say if I start slowly," said ${p}. "So I won't start slowly."`,
    ]),
    pick([
      `Not everybody in the dressing room will be cheering. Somebody's shirt has just become less safe, and at training the first tackle on the new man was, witnesses say, "a proper welcome". ${p} got up, grinned and asked for the ball again.`,
      `${mgr} is not one for long introductions. "He'll be loved here or he'll be shouted at," said the manager. "I don't think there's a version where nobody notices him."`,
      loan
        ? `A loan is a strange thing, half a home and half an audition. "I know I might be gone again before I learn where everything is," said ${p}. "So I'm learning quickly."`
        : `"I didn't sign him for what he's done," said ${mgr}. "I signed him because he was cross about what he hasn't."`,
    ]),
  ];
}

export function departureStory(c: Colour, player: string, to: string, loan: boolean): string[] {
  const p = surname(player);
  const { pick, mgr, club } = c;
  const { kit, fan } = storyCast(c.save);
  return [
    pick([
      `He did the rounds before he went. The canteen, the laundry, the physio's room, a handshake here and a long hug there. ${kit} got a signed shirt and pretended to have something in both eyes.`,
      `${p} cleared his locker early, before the others came in. He left one thing behind on purpose, a pair of worn-out boots, with a note for whoever gets his peg. The note says: "Earn it."`,
      `The conversation with ${mgr} lasted less than ten minutes. Both came out of the office looking as if they had expected it to be harder, and as if that were the sad part.`,
    ]),
    loan
      ? pick([
        `"I need to play. It's that simple," said ${p}. "I'd rather come back with bruises than stay here with a clean shirt."`,
        `"I told ${mgr} I'd be back to make life difficult," said ${p}. "The answer was: that's the idea."`,
      ])
      : pick([
        `"I wanted to say goodbye properly and I couldn't get the words out," said ${p}. "So if anybody at ${club} is reading this: that was me saying it."`,
        `"There were days here I'll tell my kids about," said ${p}. "There were also days I'll keep to myself."`,
        `"Did I want to go? Ask me something easier," said ${p}, and he was already walking.`,
      ]),
    pick([
      `${fan} took it badly. "You tell yourself not to get attached," said the season-ticket holder. "Forty years I've been telling myself that."`,
      `"You don't replace a person, you replace a job," said ${mgr}. "The job I can fill. The noise he made in the mornings, I'm not so sure."`,
      `Whether ${to} know what they are getting is another matter. "He'll drive them mad for a month," said one former team-mate now, "and then they won't be able to imagine the place without him."`,
    ]),
  ];
}

export function rumourStory(c: Colour, player: string, buyer: string, seller: string, ours: boolean): string[] {
  const p = surname(player);
  const { pick, mgr } = c;
  return [
    pick([
      `It started, as these things do, with a man nobody recognised in a seat nobody usually buys, writing in a small black notebook every time ${p} touched the ball.`,
      `A table for three, a corner by the window, phones face down. People who were in the restaurant say the lunch between ${p}'s camp and somebody who knows ${buyer} well lasted long enough for two desserts.`,
      `${p}'s phone buzzed all through the team meal. He turned it over once, looked at the screen, and turned it back. "Everybody at the table saw it," says a source close to the squad. "Nobody said a word."`,
    ]),
    ours
      ? pick([
        `"He's my player, and I've got plans with his name written on them in pen," said ${mgr}. "If somebody wants to ruin my handwriting, they can ring me."`,
        `"I've told him what I think. He's told me what he thinks," said ${mgr}. "We both enjoyed one half of that conversation."`,
        `Those around ${p} insist he has asked for nothing. They also point out, unprompted, that he has not said no.`,
      ])
      : pick([
        `${mgr} did not bite when the name came up. "I like a lot of players," said the manager, and then spoiled it by smiling.`,
        `At ${seller} they are not amused. "If they want him they know where we are," says one voice there, "and they know it won't be a short conversation."`,
      ]),
    pick([
      `The player himself is said to be calm. The people around him are not. In this business that usually means something is moving.`,
      `One team-mate has started calling ${p} "the tourist". It got a laugh the first time. It got a smaller one the second.`,
    ]),
  ];
}

export function injuryColour(c: Colour, player: string, serious: boolean): string[] {
  const p = surname(player);
  const { pick, mgr } = c;
  const { kit } = storyCast(c.save);
  return [
    pick([
      `He knew straight away. ${p} put one hand up, looked at the bench and shook his head, and the shouting around him stopped.`,
      `The physio asked him three questions. ${p} answered the first two and only stared at the ceiling for the third.`,
      `${p} tried to walk it off, because players always do. He got about five steps. ${kit} was already holding the door open.`,
    ]),
    pick([
      `"I told him the grass will still be there when he gets back," said ${mgr}. "He told me where I could put the grass. So he's fine, up here."`,
      `"He sat in the dressing room and asked who was marking his man next," said ${mgr}. "I said, not you. That was the worst part of my week."`,
      serious
        ? `"I'm not going to stand here and talk about shape and options," said ${mgr}. "I've just seen one of my players trying not to cry in front of the younger ones."`
        : `"He's already asked me twice whether he can train," said ${mgr}. "I've hidden his boots."`,
    ]),
    pick([
      `His place is now somebody's chance. In the corridor nobody says that out loud, but at training the tempo went up by itself.`,
      `The others have hung his shirt on its usual peg. It was nobody's idea in particular. It was just there in the morning.`,
    ]),
  ];
}

/** A few sentences that make a player a character, for features. */
export function playerColour(c: Colour, player: string): string[] {
  const p = surname(player);
  const { pick, mgr, club } = c;
  const { kit } = storyCast(c.save);
  return [
    pick([
      `${p} is first in and last out, but not for the reason people think. "He can't find his car keys," says ${kit}. "Every day. Brilliant footballer. Cannot find his keys."`,
      `Ask about ${p} at the training ground and people start smiling before they start talking. He keeps a list on his phone of everybody who ever told him no. He says it is a joke. Nobody has seen him delete a name.`,
      `${p} always sits in the same seat on the bus, second row from the back, by the window, headphones on and nothing playing. "I just like people to think I can't hear them," he says. "You learn a lot."`,
    ]),
    pick([
      `"He came to my office and told me I was wrong about him," says ${mgr}. "I said, show me. He's been showing me ever since, some days louder than others."`,
      `"There's a stubborn streak in him that will either make him or finish him," says ${mgr}. "I've got a similar one, so we understand each other."`,
      `"I've shouted at him more than at anybody," says ${mgr}. "He knows what that means. I don't waste my voice."`,
    ]),
    pick([
      `And ${p} himself? "I don't want to be remembered for a good spell," he says. "Anybody can have a good spell. I want them to argue about me in the pub in twenty years."`,
      `"I had a bad night early on here," says ${p}. "I sat in the car park for an hour and thought, this isn't going to work. I still park in the same spot. It keeps me honest."`,
      `"People think I'm calm," says ${p}. "I'm not calm. I'm just quiet. Ask my team-mates at ${club}, they know the difference."`,
    ]),
  ];
}
