// Explicit lecture reference/example data, never labelled as student measurements.
export const CALIBRATION_EXAMPLE=[[.184,49.42],[.662,158.35],[1.170,274.36],[1.330,309.82]];
export const NA_EXAMPLE=[[.511,130.35],[1.275,301.27],[1.786,412.34]];
// Table 3: detector exit Ek -> incident E0, MeV, PDF p13.
export const AL_CORRECTION=[[.2,.317],[.25,.360],[.3,.404],[.35,.451],[.4,.497],[.45,.545],[.5,.595],[.55,.640],[.6,.690],[.65,.740],[.7,.790],[.75,.840],[.8,.887],[.85,.937],[.9,.988],[.95,1.039],[1,1.090],[1.05,1.137],[1.1,1.184],[1.15,1.239],[1.2,1.286],[1.25,1.333],[1.3,1.388],[1.35,1.435],[1.4,1.489],[1.45,1.536],[1.5,1.583],[1.55,1.638],[1.6,1.685],[1.65,1.740],[1.7,1.787],[1.75,1.834],[1.8,1.889],[1.85,1.936],[1.9,1.991],[1.95,2.035]];
// Table 4 p14 lists incident E1, exit E2. Reverse lookup reconstructs incident energy.
// Its row headings and the paragraph/formula are inconsistent; the UI discloses this choice.
export const PLASTIC_CORRECTION=[[.365,.382],[.571,.581],[.770,.777],[.966,.973],[1.166,1.173],[1.360,1.367],[1.557,1.567],[1.747,1.752]];
export const CU_EXAMPLE_THICKNESS=[3.14,2.90,3.00,2.84,2.90,2.90,2.96,2.80,2.88,2.80];
export const CU_EXAMPLE_COUNTS=[103296,89776,78326,66917,58459,49984,43315,36923,32134,27416,23495];
