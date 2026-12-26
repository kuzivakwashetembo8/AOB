# audio

Engine audio lives behind the game runtime and uses the shared effects mixer.

## North Heights street audio

The ambient mixer uses the same effects volume and vehicle window filtering as street traffic. Five original field-style ambience takes generated for AOB with OpenAI Sound are packed in heights.mp3. The mono tracks are distant city traffic, commercial bustle, leaves, night insects and a residential garden. Each 13-second take has a one-second overlapping seam, leaving five 12-second loops. One 24 kHz decode serves the entire district.

The mix samples the building, parking, tree and zebra-crossing plans four times a second. The crossing tick marks proximity to paint and does not indicate safe passage. Height above local terrain controls wind. Indoors, street layers recede and wind stops. The parking reflection is a short delayed copy of effects with no feedback. Radio is independent.

Greet triggers a wave and spoken greeting when a visible, available pedestrian is within 3.2 m of Reese. Spontaneous encounters remain independent. A forward punch checks reach and obstruction at contact. A struck pedestrian may object, question Reese, flee or swing back. Moving out of range before the counter lands avoids the hit reaction. This feature does not add persistent health or mission dialogue.

## North Heights weather

Six original sound effects generated for AOB with OpenAI Sound share one mono 24 kHz bank in weather.mp3. Four crossfaded loops cover open-air rain, drops on a closed vehicle, tyre spray and outdoor wind. The final two sounds are thunder and a shallow splash. The weather renderer supplies the transition blend and lightning pulses. Cloud cover increases leaf rustle and reduces birdsong. Storms also produce occasional distant thunder during daylight.

The street has no visible puddle geometry. Stable wet areas on hard ground trigger a splash on foot contact for either playable character. Surface wetness decays after rain stops. A single spray loop follows moving traffic and the occupied car, including reverse travel. Interior rain is filtered and quieter. Window and roof impacts use a separate cabin recording.
