/**
 * Procedural ISL sign animations for time words and core recognised vocabulary.
 * NOTE: Marked unreviewed until verified by a Deaf signer/interpreter.
 */

const finish = (ref) => {
  if (ref.pending === false) {
    ref.pending = true;
    ref.animate();
  }
};

function resetArms(a) {
  a.push(["mixamorigRightArm", "rotation", "x", 0, "+"]);
  a.push(["mixamorigRightArm", "rotation", "y", 0, "-"]);
  a.push(["mixamorigRightArm", "rotation", "z", Math.PI / 3, "+"]);
  a.push(["mixamorigRightForeArm", "rotation", "x", 0, "-"]);
  a.push(["mixamorigRightForeArm", "rotation", "y", Math.PI / 1.5, "+"]);
  a.push(["mixamorigRightForeArm", "rotation", "z", 0, "-"]);
  a.push(["mixamorigRightHand", "rotation", "x", 0, "-"]);
  a.push(["mixamorigRightHand", "rotation", "y", 0, "-"]);
  a.push(["mixamorigRightHand", "rotation", "z", 0, "-"]);

  a.push(["mixamorigLeftArm", "rotation", "x", 0, "+"]);
  a.push(["mixamorigLeftArm", "rotation", "y", 0, "+"]);
  a.push(["mixamorigLeftArm", "rotation", "z", -Math.PI / 3, "-"]);
  a.push(["mixamorigLeftForeArm", "rotation", "x", 0, "-"]);
  a.push(["mixamorigLeftForeArm", "rotation", "y", -Math.PI / 1.5, "-"]);
  a.push(["mixamorigLeftForeArm", "rotation", "z", 0, "+"]);
  a.push(["mixamorigLeftHand", "rotation", "x", 0, "-"]);
  a.push(["mixamorigLeftHand", "rotation", "y", 0, "+"]);
  a.push(["mixamorigLeftHand", "rotation", "z", 0, "+"]);

  for (const side of ["Right", "Left"]) {
    const dir = side === "Right" ? "-" : "+";
    for (const finger of ["Index", "Middle", "Ring", "Pinky"]) {
      for (const seg of ["1", "2", "3"]) {
        a.push([`mixamorig${side}Hand${finger}${seg}`, "rotation", "z", 0, dir]);
      }
    }
    a.push([`mixamorig${side}HandThumb1`, "rotation", "x", 0, "-"]);
    a.push([`mixamorig${side}HandThumb1`, "rotation", "y", 0, dir]);
    a.push([`mixamorig${side}HandThumb2`, "rotation", "y", 0, "+"]);
  }
}

export const TODAY = (ref) => {
  let a = [];
  a.push(["mixamorigRightArm", "rotation", "x", -Math.PI / 4, "-"]);
  a.push(["mixamorigRightArm", "rotation", "z", Math.PI / 5, "-"]);
  a.push(["mixamorigRightForeArm", "rotation", "x", Math.PI / 3, "+"]);
  a.push(["mixamorigRightHand", "rotation", "x", Math.PI / 6, "+"]);
  a.push(["mixamorigLeftArm", "rotation", "x", -Math.PI / 4, "-"]);
  a.push(["mixamorigLeftArm", "rotation", "z", -Math.PI / 5, "+"]);
  a.push(["mixamorigLeftForeArm", "rotation", "x", Math.PI / 3, "+"]);
  a.push(["mixamorigLeftHand", "rotation", "x", Math.PI / 6, "+"]);
  ref.animations.push(a);

  a = [];
  a.push(["mixamorigRightHand", "rotation", "x", Math.PI / 3, "+"]);
  a.push(["mixamorigLeftHand", "rotation", "x", Math.PI / 3, "+"]);
  ref.animations.push(a);

  a = [];
  resetArms(a);
  ref.animations.push(a);
  finish(ref);
};

export const YESTERDAY = (ref) => {
  let a = [];
  a.push(["mixamorigRightArm", "rotation", "x", -Math.PI / 4, "-"]);
  a.push(["mixamorigRightArm", "rotation", "z", Math.PI / 6, "-"]);
  a.push(["mixamorigRightForeArm", "rotation", "x", Math.PI / 2.2, "+"]);
  a.push(["mixamorigRightHand", "rotation", "y", -Math.PI / 4, "-"]);
  ref.animations.push(a);

  a = [];
  a.push(["mixamorigRightArm", "rotation", "x", -Math.PI / 6, "+"]);
  a.push(["mixamorigRightForeArm", "rotation", "x", Math.PI / 1.7, "+"]);
  ref.animations.push(a);

  a = [];
  resetArms(a);
  ref.animations.push(a);
  finish(ref);
};

export const TOMORROW = (ref) => {
  let a = [];
  a.push(["mixamorigRightArm", "rotation", "x", -Math.PI / 4, "-"]);
  a.push(["mixamorigRightArm", "rotation", "z", Math.PI / 6, "-"]);
  a.push(["mixamorigRightForeArm", "rotation", "x", Math.PI / 2.4, "+"]);
  a.push(["mixamorigRightHand", "rotation", "x", Math.PI / 8, "+"]);
  ref.animations.push(a);

  a = [];
  a.push(["mixamorigRightArm", "rotation", "x", -Math.PI / 2.5, "-"]);
  a.push(["mixamorigRightForeArm", "rotation", "x", Math.PI / 6, "-"]);
  ref.animations.push(a);

  a = [];
  resetArms(a);
  ref.animations.push(a);
  finish(ref);
};

export const NIGHT = (ref) => {
  let a = [];
  a.push(["mixamorigLeftArm", "rotation", "x", -Math.PI / 5, "-"]);
  a.push(["mixamorigLeftForeArm", "rotation", "x", Math.PI / 3, "+"]);
  a.push(["mixamorigRightArm", "rotation", "x", -Math.PI / 3, "-"]);
  a.push(["mixamorigRightArm", "rotation", "z", Math.PI / 5, "-"]);
  a.push(["mixamorigRightForeArm", "rotation", "x", Math.PI / 3, "+"]);
  ref.animations.push(a);

  a = [];
  a.push(["mixamorigRightArm", "rotation", "x", -Math.PI / 5, "+"]);
  a.push(["mixamorigRightHand", "rotation", "x", Math.PI / 3, "+"]);
  ref.animations.push(a);

  a = [];
  resetArms(a);
  ref.animations.push(a);
  finish(ref);
};

export const ACCIDENT = (ref) => {
  let a = [];
  a.push(["mixamorigRightArm", "rotation", "x", -Math.PI / 4, "-"]);
  a.push(["mixamorigRightArm", "rotation", "z", Math.PI / 4, "-"]);
  a.push(["mixamorigRightForeArm", "rotation", "x", Math.PI / 3, "+"]);
  a.push(["mixamorigLeftArm", "rotation", "x", -Math.PI / 4, "-"]);
  a.push(["mixamorigLeftArm", "rotation", "z", -Math.PI / 4, "+"]);
  a.push(["mixamorigLeftForeArm", "rotation", "x", Math.PI / 3, "+"]);
  ref.animations.push(a);

  a = [];
  a.push(["mixamorigRightArm", "rotation", "z", Math.PI / 10, "-"]);
  a.push(["mixamorigLeftArm", "rotation", "z", -Math.PI / 10, "+"]);
  ref.animations.push(a);

  a = [];
  resetArms(a);
  ref.animations.push(a);
  finish(ref);
};

export const ATTACK = (ref) => {
  let a = [];
  a.push(["mixamorigRightArm", "rotation", "x", -Math.PI / 3, "-"]);
  a.push(["mixamorigRightForeArm", "rotation", "x", Math.PI / 2.2, "+"]);
  a.push(["mixamorigLeftArm", "rotation", "x", -Math.PI / 4, "-"]);
  a.push(["mixamorigLeftForeArm", "rotation", "x", Math.PI / 3, "+"]);
  ref.animations.push(a);

  a = [];
  a.push(["mixamorigRightArm", "rotation", "x", -Math.PI / 2.1, "-"]);
  a.push(["mixamorigRightForeArm", "rotation", "x", Math.PI / 6, "-"]);
  ref.animations.push(a);

  a = [];
  resetArms(a);
  ref.animations.push(a);
  finish(ref);
};

export const BIKE = (ref) => {
  let a = [];
  for (const side of ["Right", "Left"]) {
    const dir = side === "Right" ? "+" : "-";
    const sign = side === "Right" ? 1 : -1;
    for (const finger of ["Index", "Middle", "Ring", "Pinky"]) {
      a.push([`mixamorig${side}Hand${finger}1`, "rotation", "z", sign * (Math.PI / 2), dir]);
      a.push([`mixamorig${side}Hand${finger}2`, "rotation", "z", sign * (Math.PI / 2), dir]);
    }
    a.push([`mixamorig${side}Arm`, "rotation", "x", -Math.PI / 4, "-"]);
    a.push([`mixamorig${side}ForeArm`, "rotation", "x", Math.PI / 3, "+"]);
  }
  ref.animations.push(a);

  a = [];
  a.push(["mixamorigRightHand", "rotation", "x", Math.PI / 6, "+"]);
  a.push(["mixamorigLeftHand", "rotation", "x", -Math.PI / 6, "-"]);
  ref.animations.push(a);

  a = [];
  resetArms(a);
  ref.animations.push(a);
  finish(ref);
};

export const CYCLE = (ref) => {
  let a = [];
  a.push(["mixamorigRightArm", "rotation", "x", -Math.PI / 4, "-"]);
  a.push(["mixamorigRightForeArm", "rotation", "x", Math.PI / 2.5, "+"]);
  a.push(["mixamorigLeftArm", "rotation", "x", -Math.PI / 4, "-"]);
  a.push(["mixamorigLeftForeArm", "rotation", "x", Math.PI / 2.5, "+"]);
  ref.animations.push(a);

  a = [];
  a.push(["mixamorigRightForeArm", "rotation", "x", Math.PI / 4, "-"]);
  a.push(["mixamorigLeftForeArm", "rotation", "x", Math.PI / 1.9, "+"]);
  ref.animations.push(a);

  a = [];
  a.push(["mixamorigRightForeArm", "rotation", "x", Math.PI / 1.9, "+"]);
  a.push(["mixamorigLeftForeArm", "rotation", "x", Math.PI / 4, "-"]);
  ref.animations.push(a);

  a = [];
  resetArms(a);
  ref.animations.push(a);
  finish(ref);
};

export const DAUGHTER = (ref) => {
  let a = [];
  a.push(["mixamorigRightArm", "rotation", "x", -Math.PI / 3, "-"]);
  a.push(["mixamorigRightForeArm", "rotation", "x", Math.PI / 2.2, "+"]);
  a.push(["mixamorigRightHand", "rotation", "x", Math.PI / 6, "+"]);
  ref.animations.push(a);

  a = [];
  a.push(["mixamorigRightArm", "rotation", "x", -Math.PI / 5, "+"]);
  a.push(["mixamorigRightForeArm", "rotation", "x", Math.PI / 3.5, "-"]);
  ref.animations.push(a);

  a = [];
  resetArms(a);
  ref.animations.push(a);
  finish(ref);
};

export const KIDNAP = (ref) => {
  let a = [];
  a.push(["mixamorigRightArm", "rotation", "x", -Math.PI / 3.5, "-"]);
  a.push(["mixamorigRightForeArm", "rotation", "x", Math.PI / 4, "+"]);
  a.push(["mixamorigLeftArm", "rotation", "x", -Math.PI / 3.5, "-"]);
  a.push(["mixamorigLeftForeArm", "rotation", "x", Math.PI / 4, "+"]);
  ref.animations.push(a);

  a = [];
  a.push(["mixamorigRightArm", "rotation", "z", Math.PI / 8, "-"]);
  a.push(["mixamorigLeftArm", "rotation", "z", -Math.PI / 8, "+"]);
  a.push(["mixamorigRightForeArm", "rotation", "x", Math.PI / 2.2, "+"]);
  a.push(["mixamorigLeftForeArm", "rotation", "x", Math.PI / 2.2, "+"]);
  ref.animations.push(a);

  a = [];
  resetArms(a);
  ref.animations.push(a);
  finish(ref);
};

export const PULL = (ref) => {
  let a = [];
  a.push(["mixamorigRightArm", "rotation", "x", -Math.PI / 2.4, "-"]);
  a.push(["mixamorigRightForeArm", "rotation", "x", Math.PI / 8, "+"]);
  a.push(["mixamorigLeftArm", "rotation", "x", -Math.PI / 2.4, "-"]);
  a.push(["mixamorigLeftForeArm", "rotation", "x", Math.PI / 8, "+"]);
  ref.animations.push(a);

  a = [];
  a.push(["mixamorigRightArm", "rotation", "x", -Math.PI / 6, "+"]);
  a.push(["mixamorigRightForeArm", "rotation", "x", Math.PI / 2.1, "+"]);
  a.push(["mixamorigLeftArm", "rotation", "x", -Math.PI / 6, "+"]);
  a.push(["mixamorigLeftForeArm", "rotation", "x", Math.PI / 2.1, "+"]);
  ref.animations.push(a);

  a = [];
  resetArms(a);
  ref.animations.push(a);
  finish(ref);
};

export const PUSH = (ref) => {
  let a = [];
  a.push(["mixamorigRightArm", "rotation", "x", -Math.PI / 6, "-"]);
  a.push(["mixamorigRightForeArm", "rotation", "x", Math.PI / 2.1, "+"]);
  a.push(["mixamorigLeftArm", "rotation", "x", -Math.PI / 6, "-"]);
  a.push(["mixamorigLeftForeArm", "rotation", "x", Math.PI / 2.1, "+"]);
  ref.animations.push(a);

  a = [];
  a.push(["mixamorigRightArm", "rotation", "x", -Math.PI / 2.3, "-"]);
  a.push(["mixamorigRightForeArm", "rotation", "x", Math.PI / 8, "-"]);
  a.push(["mixamorigLeftArm", "rotation", "x", -Math.PI / 2.3, "-"]);
  a.push(["mixamorigLeftForeArm", "rotation", "x", Math.PI / 8, "-"]);
  ref.animations.push(a);

  a = [];
  resetArms(a);
  ref.animations.push(a);
  finish(ref);
};

export const THEFT = (ref) => {
  let a = [];
  a.push(["mixamorigRightArm", "rotation", "x", -Math.PI / 3.2, "-"]);
  a.push(["mixamorigRightForeArm", "rotation", "x", Math.PI / 3, "+"]);
  a.push(["mixamorigRightHand", "rotation", "z", Math.PI / 8, "+"]);
  ref.animations.push(a);

  a = [];
  a.push(["mixamorigRightHandIndex1", "rotation", "z", Math.PI / 2.5, "+"]);
  a.push(["mixamorigRightHandMiddle1", "rotation", "z", Math.PI / 2.5, "+"]);
  a.push(["mixamorigRightForeArm", "rotation", "x", Math.PI / 2.0, "+"]);
  ref.animations.push(a);

  a = [];
  resetArms(a);
  ref.animations.push(a);
  finish(ref);
};
