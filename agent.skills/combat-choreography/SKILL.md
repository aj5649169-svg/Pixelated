---
name: combat-choreography
description: Author continuous, legible sword-fight choreography from pose keyframes — grounded feet, joint continuity, readable windup/active/recovery, visible dodge clearance, hitstop and cinematic staging. Use when adding or changing poses, tracks, weapons, impacts or camera beats in pixel_duel.html.
---

# combat-choreography

## Purpose
The film must read as one continuous fight, not a loop of random swings. Motion is authored,
then sampled deterministically.

## Rules

1. **Pose = complete data.** A pose is a full skeleton snapshot: lean, head, both arm angle
   chains, both foot targets in hip-local space, sword angle/length/mode, `twoHand` flag.
   Keyframes name a pose plus world position and facing; blending interpolates complete
   poses with `smoothstep`, never half-defined ones.
2. **Grounding.** Legs use two-bone IK from hip to an explicit foot target. A planted foot is
   a fixed world position across consecutive keyframes (convert hip-local target to world,
   keep it, convert back) — otherwise the feet skate. Clamp IK reach; never let the knee
   invert.
3. **Weapon continuity.** The hilt is at the front wrist, always. Two-handed poses IK the back
   hand onto the grip. A weapon never teleports between hands and never disappears during a
   dodge; transformations are visible (fragments converge, length grows on screen).
4. **Attack shape.** Every attack has windup (≥ 4 frames), a short active arc (2–5 frames) and
   recovery. Heavy attacks are slower and carry momentum; fast attacks are quick but still
   anticipate.
5. **Impact honesty.** Contact coordinates come from the shared event table; sparks, sound and
   camera shake use the same numbers. If the defender dodges, the impact point is where the
   blade actually lands (empty floor), not on the body.
6. **Crossings by movement.** Never swap sides by teleport. A crossing (slide, roll, flip) has
   a continuous path and its own keyframes.
7. **Weight.** Blue: low stance, two hands, long windups, bigger follow-through. Red: upright,
   one-hand, tight footwork, frequent direction changes. Both defend, both recover.
8. **Beats breathe.** Insert 0.4–0.8 s stance/recovery beats between exchanges; do not fill
   75 s with constant max-speed swinging.

## Checklist
- No foot slides while planted; no floating hips.
- Dodge clearance visible for at least 3 frames at 30 FPS.
- Blades meet at clashes within a few pixels of the recorded contact point.
- Nothing overlaps the body during a dodge, and camera keeps both fighters (or the attack)
  in frame.
