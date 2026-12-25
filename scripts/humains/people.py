"""Les trois personnes : leur corps, leurs traits. Visages inventés, réglés à la main."""

PEOPLE = {
    'brother': dict(
        meters=1.80, sex='male', ages={'young': 1.0}, muscle=0.62, weight=0.30, ideal=0.35,
        race={'caucasian': 0.9, 'asian': 0.1},
        details={
            'head/head-fat-decr': 0.5, 'head/head-oval': 0.35, 'head/head-scale-horiz-decr': 0.35, 'chin/chin-triangle': 0.25, 'cheek/*-cheek-inner-decr': 0.55, 'cheek/*-cheek-bones-incr': 0.35,
            'cheek/*-cheek-volume-decr': 0.35, 'chin/chin-bones-decr': 0.15, 'chin/chin-width-decr': 0.4, 'chin/chin-prominent-incr': 0.15,
            'eyebrows/eyebrows-trans-down': 0.55, 'eyebrows/eyebrows-angle-down': 0.55, 'eyebrows/eyebrows-trans-forward': 0.3,
            'eyes/*-eye-height2-decr': 0.1, 'eyes/*-eye-eyefold-down': 0.2,
            'nose/nose-hump-incr': 0.25, 'nose/nose-width2-decr': 0.4, 'nose/nose-scale-horiz-decr': 0.2, 'nose/nose-scale-vert-incr': 0.1, 'nose/nose-point-width-decr': 0.2,
            'mouth/mouth-scale-horiz-decr': 0.1, 'mouth/mouth-angles-down': 0.2, 'mouth/mouth-upperlip-height-decr': 0.2,
            'neck/neck-scale-horiz-decr': 0.1,
            'asym/asym-brown-1-l': 0.25, 'asym/asym-mouth-1-r': 0.25, 'asym/asym-nose-1-l': 0.3, 'asym/asym-jaw-2-r': 0.25, 'asym/asym-eye-2-l': 0.2,
        }),
    'sister': dict(
        meters=1.33, sex='female', ages={'child': 0.88, 'baby': 0.12}, muscle=0.45, weight=0.38, ideal=0.0,
        race={'caucasian': 0.9, 'asian': 0.1},
        details={
            'head/head-oval': 0.25, 'chin/chin-width-decr': 0.35, 'chin/chin-triangle': 0.2, 'nose/nose-point-up': 0.25, 'nose/nose-scale-horiz-decr': 0.15,
            'eyebrows/eyebrows-angle-down': 0.32, 'eyebrows/eyebrows-trans-down': 0.2, 'mouth/mouth-angles-up': 0.55, 'mouth/mouth-scale-horiz-incr': 0.1, 'mouth/mouth-upperlip-height-decr': 0.35, 'mouth/mouth-lowerlip-height-decr': 0.25, 'eyes/*-eye-height2-decr': 0.12,
            'asym/asym-brown-2-l': 0.3, 'asym/asym-mouth-1-l': 0.3, 'asym/asym-eye-1-r': 0.2, 'asym/asym-cheek-1-l': 0.3,
        }),
    'mother': dict(
        meters=1.66, sex='female', ages={'young': 0.62, 'old': 0.38}, muscle=0.42, weight=0.42, ideal=0.35,
        race={'caucasian': 0.92, 'asian': 0.08},
        details={
            'head/head-fat-decr': 0.25, 'head/head-oval': 0.55, 'cheek/*-cheek-bones-incr': 0.45, 'cheek/*-cheek-inner-decr': 0.25,
            'chin/chin-width-decr': 0.45, 'chin/chin-bones-decr': 0.35, 'chin/chin-prominent-decr': 0.15, 'neck/neck-scale-horiz-decr': 0.45, 'neck/neck-scale-depth-decr': 0.35,
            'eyes/*-eye-eyefold-down': 0.1, 'eyes/*-eye-height2-incr': 0.3, 'eyes/*-eye-height1-incr': 0.1, 'eyes/*-eye-scale-incr': 0.15, 'eyes/*-eye-corner2-down': 0.12, 'eyes/*-eye-bag-incr': 0.3,
            'eyebrows/eyebrows-angle-down': 0.1, 'eyebrows/eyebrows-trans-up': 0.15, 'eyebrows/eyebrows-trans-backward': 0.35, 'forehead/forehead-nubian-incr': 0.1,
            'nose/nose-width2-decr': 0.35, 'nose/nose-scale-horiz-decr': 0.3, 'nose/nose-scale-depth-decr': 0.15, 'nose/nose-hump-incr': 0.08, 'nose/nose-point-width-decr': 0.2,
            'mouth/mouth-angles-down': 0.12, 'mouth/mouth-upperlip-height-incr': 0.35, 'mouth/mouth-lowerlip-height-incr': 0.3, 'mouth/mouth-lowerlip-volume-incr': 0.3, 'mouth/mouth-scale-horiz-decr': 0.1,
            'asym/asym-brown-1-r': 0.25, 'asym/asym-mouth-2-l': 0.2, 'asym/asym-nose-2-r': 0.2, 'asym/asym-jaw-1-l': 0.2, 'asym/asym-eye-3-r': 0.2,
        }),
}
