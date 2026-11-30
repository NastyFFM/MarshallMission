# Marshall look filter (sourced by the film scripts): black and white, but strongly coloured highlights (gold text,
# lamps, guitar, confetti) and bright warm text turn neon green #D2FF00. Skin stays grey (below the saturation cut).
# ffmpeg filter in $NEON; tune the cuts here: saturation 115/50, warm text lum 205/25.
L="(0.299*r(X,Y)+0.587*g(X,Y)+0.114*b(X,Y))"
MX="max(max(r(X,Y),g(X,Y)),b(X,Y))"; MN="min(min(r(X,Y),g(X,Y)),b(X,Y))"
M="max(clip(($MX-$MN-115)/50,0,1)*clip(($L-110)/60,0,1),clip((r(X,Y)-b(X,Y)-12)/20,0,1)*clip(($L-205)/25,0,1))"
NEON="format=rgb24,geq=r='$L*(1-$M)+210*min(1,$L/170)*$M':g='$L*(1-$M)+255*min(1,$L/170)*$M':b='$L*(1-$M)',eq=contrast=1.1"
# Stronger variant for the sound-wave slide: every clearly coloured pixel (waves, lamps, fabric) goes neon.
MS="clip(($MX-$MN-45)/40,0,1)*clip(($MX-60)/50,0,1)"
NEON_STRONG="format=rgb24,geq=r='$L*(1-$MS)+210*min(1,$MX/150)*$MS':g='$L*(1-$MS)+255*min(1,$MX/150)*$MS':b='$L*(1-$MS)',eq=contrast=1.1"
