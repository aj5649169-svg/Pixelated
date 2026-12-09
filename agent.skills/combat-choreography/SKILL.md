---
name: combat-choreography
description: Author continuous, legible sword-fight choreography from pose keyframes — grounded feet, joint continuity, readable windup/active/recovery, visible dodge clearance, hitstop and cinematic staging. Use when adding or changing poses, tracks, weapons, impacts or camera beats in pixel_duel.html.
---

# combat-choreography

## Purpose
The film must read as one continuous fight, not a loop of random swings. Motion is authored,
then sampled deterministically.

## Rules

1. **Author the whole pose.** Block hips, lean, heels, wrist and blade direction for both
   fighters. Keep separate load, acceleration, active, follow-through and recovery poses.
   Use the five-second cut to review the rig before propagating changes.
2. **Grounding.** Solve from each hip to its heel in world space. A planted heel keeps its
   world coordinate while the other foot swings. Feet and wrists are endpoints of two-bone
   chains with bounded flexion. A facing transition interpolates shoulder depth and world
   blade direction so a reversal never mirrors the entire rig.
3. **Grips.** Place the front wrist inside both shoulders’ usable reach and derive the rear
   wrist from a fixed offset along the handle. Blend grip acquisition over several frames.
   Check spacing and inspect silhouette breaks between forearms, blade and torso.
4. **Speed.** Spend screen time on the load and release. Inspect every active frame of a
   major beat, including approach, blade arc, dodge clearance and the floor or blade contact.
5. **Shared contact.** Stage both wrists relative to one target. Sample the exact
   presentation frame through hitstop, build the visible blade outlines and verify that
   both cover the contact. Use the intersection for sparks and sound. A tolerance of one
   quarter of the narrower blade’s width bounds the centerline check. A floor impact uses
   the same rendered blade tip used by the floor-contact check.
6. **Crossings by movement.** Never swap sides by teleport. A crossing (slide, roll, flip) has
   a continuous path and its own keyframes.
7. **Weight.** Blue: low stance, two hands, long windups, bigger follow-through. Red: upright,
   one-hand, tight footwork, frequent direction changes. Both defend, both recover.
8. **Beats breathe.** Insert 0.4–0.8 s stance/recovery beats between exchanges; do not fill
   the timeline with constant max-speed swinging.

## Checklist
- No foot slides while planted; no floating hips.
- Dodge clearance visible for at least 3 rendered frames.
- Blades meet at clashes within a few pixels of the recorded contact point.
- Nothing overlaps the body during a dodge, and camera keeps both fighters (or the attack)
  in frame.
