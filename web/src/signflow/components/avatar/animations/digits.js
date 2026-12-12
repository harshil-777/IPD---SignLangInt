/**
 * Digit sign animations (0-9) for ISL number playback.
 * Marked unreviewed until verified by a Deaf signer/interpreter.
 */

const finish = (ref) => {
  if (ref.pending === false) {
    ref.pending = true;
    ref.animate();
  }
};

function makeDigit(raisedFingers, useThumb = false) {
  return (ref) => {
    const allFingers = ["Index", "Middle", "Ring", "Pinky"];
    let a = [];

    for (const finger of allFingers) {
      const target = raisedFingers.includes(finger) ? 0 : Math.PI / 2;
      const dir = target > 0 ? "+" : "-";
      a.push([`mixamorigRightHand${finger}1`, "rotation", "z", target, dir]);
      a.push([`mixamorigRightHand${finger}2`, "rotation", "z", target, dir]);
      a.push([`mixamorigRightHand${finger}3`, "rotation", "z", target, dir]);
    }

    if (!useThumb) {
      a.push(["mixamorigRightHandThumb1", "rotation", "x", Math.PI / 3, "+"]);
      a.push(["mixamorigRightHandThumb2", "rotation", "y", -Math.PI / 4, "-"]);
    }

    a.push(["mixamorigRightArm", "rotation", "x", -Math.PI / 8, "-"]);
    a.push(["mixamorigRightForeArm", "rotation", "z", Math.PI / 4.5, "+"]);
    a.push(["mixamorigRightHand", "rotation", "y", Math.PI / 5, "+"]);
    ref.animations.push(a);

    a = [];
    for (const finger of allFingers) {
      a.push([`mixamorigRightHand${finger}1`, "rotation", "z", 0, "-"]);
      a.push([`mixamorigRightHand${finger}2`, "rotation", "z", 0, "-"]);
      a.push([`mixamorigRightHand${finger}3`, "rotation", "z", 0, "-"]);
    }
    a.push(["mixamorigRightHandThumb1", "rotation", "x", 0, "-"]);
    a.push(["mixamorigRightHandThumb2", "rotation", "y", 0, "+"]);
    a.push(["mixamorigRightArm", "rotation", "x", 0, "+"]);
    a.push(["mixamorigRightForeArm", "rotation", "z", 0, "-"]);
    a.push(["mixamorigRightHand", "rotation", "y", 0, "-"]);
    ref.animations.push(a);

    finish(ref);
  };
}

export const DIGIT_0 = makeDigit([], false);
export const DIGIT_1 = makeDigit(["Index"], false);
export const DIGIT_2 = makeDigit(["Index", "Middle"], false);
export const DIGIT_3 = makeDigit(["Index", "Middle", "Ring"], false);
export const DIGIT_4 = makeDigit(["Index", "Middle", "Ring", "Pinky"], false);
export const DIGIT_5 = makeDigit(["Index", "Middle", "Ring", "Pinky"], true);
export const DIGIT_6 = makeDigit(["Pinky"], true);
export const DIGIT_7 = makeDigit(["Ring", "Pinky"], true);
export const DIGIT_8 = makeDigit(["Middle", "Ring", "Pinky"], true);
export const DIGIT_9 = makeDigit(["Index", "Middle", "Ring", "Pinky"], false);

export const DIGITS = {
  "0": DIGIT_0,
  "1": DIGIT_1,
  "2": DIGIT_2,
  "3": DIGIT_3,
  "4": DIGIT_4,
  "5": DIGIT_5,
  "6": DIGIT_6,
  "7": DIGIT_7,
  "8": DIGIT_8,
  "9": DIGIT_9,
};
