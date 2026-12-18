-- Main AMS PubMed topic.
-- 1) AMS MeSH or stewardship phrases alone are enough.
-- 2) Use/exposure still needs a high-signal study/design/scope block
--    (no loose intervention*/implementation/guidance/recommendation*/ASP).
-- 3) Priority journals: antibiotic/antimicrobial in TITLE only.
--    Lancet list is ID/public-health titles only. No Nat Commun.
--    J Clin Microbiol is in this list. OFID and JCM are not all-pubs.
-- 4) Named drugs (vancomycin, pip-tazo, etc.) only with a stewardship
--    co-term, so PK/toxicity papers without an AMS frame stay out.
--    Oral step-down phrases include oral transitional / stepdown / IVOST.
-- 5) Diagnostic stewardship / antibiogram / procalcitonin-guided (any journal).
-- 6) All research articles from CID, ICHE, ASHE only (not OFID, not JCM).
--    OFID and JCM match only with stewardship / antibiotic* / antimicrobial*
--    / antifungal* / prescribing / named drug in Title/Abstract.
--    Still drop case reports, letters, editorials, comments, animal-only.
-- 7) Major-topic MeSH: Anti-Bacterial Agents adverse effects or therapeutic use
--    ([MAJR] = starred heading in PubMed). Not plain [MeSH] (too broad).
-- 8) Named drug in TITLE plus versus/vs OR adoption/uptake/prophylaxis
--    in TITLE plus a clinical indication word in TITLE
--    (treatment / therapy / infection / BSI / pneumonia / endocarditis).
--    Catches comparative trials (e.g. SAVE) and practice-uptake / surgical
--    prophylaxis without a stewardship phrase. Not bare use[Title].
--    Not all of IJAA.
-- 9) antifungal* in TITLE in CMI / CID / OFID / Lancet Infect Dis / NEJM
--    only. Not antifungal MAJR. Not CMI all-pubs.
-- 10) Azithromycin in TITLE plus wheeze/preschool in TITLE, NEJM or JAMA
--     only. Catches trials such as AZ-SWED, whose title names the drug
--     rather than the word antibiotic. Not azithromycin in any journal.
-- 11) The use/exposure block also accepts prescribing outcome phrases
--     (antibiotic prescribing, prescription(s), course(s), prophylaxis).
--     Still requires the design/scope block. Not bare antibiotic treatment.
-- 12) Electronic prescribing / e-prescribing only with antibiotic,
--     antimicrobial, stewardship, or drug allergy. Not every prescribing
--     system paper.
-- 13) Lancet Primary Care (NLM: Lancet Prim Care) joins the
--     antibiotic-in-title journal list. Not all papers from that journal.
-- 14) Named influenza/COVID antivirals in TITLE only (oseltamivir,
--     baloxavir, zanamivir, peramivir, remdesivir, nirmatrelvir,
--     molnupiravir) when the title says randomized/randomised, or the
--     paper is an RCT, systematic review, or meta-analysis, and only in
--     Lancet, Lancet Infect Dis, NEJM, or JAMA. Not acyclovir or
--     valacyclovir. Not those drugs in any other journal.
-- Animal exclusion stays (animals NOT humans) plus veterinary journals/titles.
-- Also NOT case series / a case of / case-report journals; NOT Microbiology
-- Spectrum unless stewardship / diagnostic stewardship in Title/Abstract;
-- NOT hand-hygiene/PPE/CLABSI/CAUTI titles unless antibiotic/stewardship.
-- NOT disk diffusion / disc diffusion in Title/Abstract (local susceptibility surveys).
-- AI stewardship matches main.
-- Run in Supabase SQL Editor (ASCII comments only).

UPDATE public.topics
SET query_string = '(
  "Antimicrobial Stewardship"[MeSH]
  OR "antimicrobial stewardship"[Title/Abstract]
  OR "antibiotic stewardship"[Title/Abstract]
  OR
  (
    (
      "antibiotic use"[Title/Abstract]
      OR "antimicrobial use"[Title/Abstract]
      OR "antimicrobial exposure"[Title/Abstract]
      OR "antibiotic exposure"[Title/Abstract]
      OR "antibiotic prescribing"[Title/Abstract]
      OR "antimicrobial prescribing"[Title/Abstract]
      OR "antibiotic prescription"[Title/Abstract]
      OR "antibiotic prescriptions"[Title/Abstract]
      OR "antibiotic course"[Title/Abstract]
      OR "antibiotic courses"[Title/Abstract]
      OR "antibiotic prophylaxis"[Title/Abstract]
    )
    AND
    (
      "Practice Guideline"[Publication Type]
      OR "Guideline"[Publication Type]
      OR "Systematic Review"[Publication Type]
      OR "Meta-Analysis"[Publication Type]
      OR "Randomized Controlled Trial"[Publication Type]
      OR "Controlled Clinical Trial"[Publication Type]
      OR "Observational Study"[Publication Type]
      OR "Comparative Study"[Publication Type]
      OR "Multicenter Study"[Publication Type]
      OR "Clinical Trial"[Publication Type]

      OR guideline*[Title/Abstract]
      OR "consensus statement"[Title/Abstract]
      OR "consensus guideline"[Title/Abstract]

      OR national[Title/Abstract]
      OR international[Title/Abstract]
      OR multicountry[Title/Abstract]
      OR "multi-country"[Title/Abstract]
      OR worldwide[Title/Abstract]

      OR "systematic review"[Title/Abstract]
      OR "meta-analysis"[Title/Abstract]
      OR "meta analysis"[Title/Abstract]

      OR randomized[Title/Abstract]
      OR randomised[Title/Abstract]
      OR "controlled trial"[Title/Abstract]
      OR "clinical trial"[Title/Abstract]

      OR cohort[Title/Abstract]
      OR "cross-sectional"[Title/Abstract]
      OR "cross sectional"[Title/Abstract]
      OR observational[Title/Abstract]
      OR prospective[Title/Abstract]
      OR retrospective[Title/Abstract]
      OR multicenter[Title/Abstract]
      OR multicentre[Title/Abstract]
      OR "multi-center"[Title/Abstract]
      OR "multi-centre"[Title/Abstract]
      OR "interrupted time series"[Title/Abstract]
      OR "quasi-experimental"[Title/Abstract]
      OR "before-and-after"[Title/Abstract]
      OR "before and after"[Title/Abstract]
      OR "difference-in-differences"[Title/Abstract]
      OR "difference in differences"[Title/Abstract]

      OR "stewardship program"[Title/Abstract]
      OR "stewardship programme"[Title/Abstract]
      OR "antimicrobial stewardship program"[Title/Abstract]
      OR "antibiotic stewardship program"[Title/Abstract]
      OR "quality improvement"[Title/Abstract]
    )
  )
  OR
  (
    (
      antimicrobial[Title]
      OR antimicrobials[Title]
      OR antibiotic[Title]
      OR antibiotics[Title]
    )
    AND
    (
      "Lancet"[Journal]
      OR "Lancet Infect Dis"[Journal]
      OR "Lancet Microbe"[Journal]
      OR "Lancet Glob Health"[Journal]
      OR "Lancet Public Health"[Journal]
      OR "Lancet Digit Health"[Journal]
      OR "Lancet Reg Health Eur"[Journal]
      OR "Lancet Reg Health Am"[Journal]
      OR "Lancet Reg Health West Pac"[Journal]
      OR "Lancet Reg Health Southeast Asia"[Journal]
      OR "EClinicalMedicine"[Journal]
      OR "Lancet Prim Care"[Journal]
      OR "Lancet Primary Care"[Journal]

      OR "N Engl J Med"[Journal]
      OR "New England Journal of Medicine"[Journal]

      OR "JAMA"[Journal]

      OR "Nature"[Journal]
      OR "Nat Med"[Journal]
      OR "Nat Microbiol"[Journal]
      OR "npj Antimicrob Resist"[Journal]
      OR "Clin Microbiol Infect"[Journal]
      OR "Clinical Microbiology and Infection"[Journal]
      OR "CMI Commun"[Journal]
      OR "CMI Communications"[Journal]
      OR "Infect Control Hosp Epidemiol"[Journal]
      OR "Infection Control and Hospital Epidemiology"[Journal]
      OR "Clin Infect Dis"[Journal]
      OR "Clinical Infectious Diseases"[Journal]
      OR "Open Forum Infect Dis"[Journal]
      OR "Open Forum Infectious Diseases"[Journal]
      OR "Antimicrob Steward Healthc Epidemiol"[Journal]
      OR "Antimicrobial Stewardship & Healthcare Epidemiology"[Journal]
      OR "Antimicrobial Stewardship and Healthcare Epidemiology"[Journal]
      OR "J Clin Microbiol"[Journal]
      OR "Journal of Clinical Microbiology"[Journal]
    )
  )
  OR
  (
    (
      stewardship[Title/Abstract]
      OR de-escalat*[Title/Abstract]
      OR deescalat*[Title/Abstract]
      OR "audit and feedback"[Title/Abstract]
      OR "prospective audit"[Title/Abstract]
      OR "iv to oral"[Title/Abstract]
      OR "iv to po"[Title/Abstract]
      OR "intravenous to oral"[Title/Abstract]
      OR "oral switch"[Title/Abstract]
      OR "oral step-down"[Title/Abstract]
      OR "oral stepdown"[Title/Abstract]
      OR "oral transitional"[Title/Abstract]
      OR "transitional therapy"[Title/Abstract]
      OR "step-down therapy"[Title/Abstract]
      OR "step down therapy"[Title/Abstract]
      OR IVOST[Title/Abstract]
      OR "early oral antibiotic"[Title/Abstract]
      OR "early oral therapy"[Title/Abstract]
      OR "days of therapy"[Title/Abstract]
      OR "duration of therapy"[Title/Abstract]
      OR "length of therapy"[Title/Abstract]
      OR "antibiotic timeout"[Title/Abstract]
      OR prescribing[Title/Abstract]
    )
    AND
    (
      vancomycin[Title/Abstract]
      OR piperacillin*[Title/Abstract]
      OR "pip-tazo"[Title/Abstract]
      OR "pip/tazo"[Title/Abstract]
      OR piptazo[Title/Abstract]
      OR tazobactam[Title/Abstract]
      OR meropenem[Title/Abstract]
      OR imipenem[Title/Abstract]
      OR ertapenem[Title/Abstract]
      OR doripenem[Title/Abstract]
      OR carbapenem*[Title/Abstract]
      OR ceftriaxone[Title/Abstract]
      OR cefepime[Title/Abstract]
      OR ceftazidime[Title/Abstract]
      OR cefazolin[Title/Abstract]
      OR cefotaxime[Title/Abstract]
      OR cephalexin[Title/Abstract]
      OR cefalexin[Title/Abstract]
      OR cefadroxil[Title/Abstract]
      OR cephalosporin*[Title/Abstract]
      OR ciprofloxacin[Title/Abstract]
      OR levofloxacin[Title/Abstract]
      OR moxifloxacin[Title/Abstract]
      OR fluoroquinolon*[Title/Abstract]
      OR azithromycin[Title/Abstract]
      OR linezolid[Title/Abstract]
      OR daptomycin[Title/Abstract]
      OR gentamicin[Title/Abstract]
      OR tobramycin[Title/Abstract]
      OR amikacin[Title/Abstract]
      OR aminoglycoside*[Title/Abstract]
      OR amoxicillin[Title/Abstract]
      OR ampicillin[Title/Abstract]
      OR metronidazole[Title/Abstract]
      OR clindamycin[Title/Abstract]
      OR doxycycline[Title/Abstract]
      OR "trimethoprim-sulfamethoxazole"[Title/Abstract]
      OR cotrimoxazole[Title/Abstract]
      OR "co-trimoxazole"[Title/Abstract]
      OR colistin[Title/Abstract]
      OR polymyxin*[Title/Abstract]
      OR aztreonam[Title/Abstract]
      OR ceftaroline[Title/Abstract]
      OR ceftolozane[Title/Abstract]
      OR cefiderocol[Title/Abstract]
      OR nitrofurantoin[Title/Abstract]
      OR fosfomycin[Title/Abstract]
      OR fidaxomicin[Title/Abstract]
      OR nafcillin[Title/Abstract]
      OR oxacillin[Title/Abstract]
      OR penicillin*[Title/Abstract]
      OR "beta-lactam"[Title/Abstract]
      OR "beta lactam"[Title/Abstract]
    )
  )
  OR
  (
    "diagnostic stewardship"[Title/Abstract]
    OR antibiogram*[Title/Abstract]
    OR "procalcitonin-guided"[Title/Abstract]
    OR
    (
      procalcitonin[Title/Abstract]
      AND
      (
        antibiotic*[Title/Abstract]
        OR antimicrobial*[Title/Abstract]
        OR stewardship[Title/Abstract]
        OR "duration of"[Title/Abstract]
      )
    )
  )
  OR
  (
    "Clin Infect Dis"[Journal]
    OR "Infect Control Hosp Epidemiol"[Journal]
    OR "Antimicrob Steward Healthc Epidemiol"[Journal]
  )
  OR
  (
    (
      "Open Forum Infect Dis"[Journal]
      OR "Open Forum Infectious Diseases"[Journal]
      OR "J Clin Microbiol"[Journal]
      OR "Journal of Clinical Microbiology"[Journal]
    )
    AND
    (
      stewardship[Title/Abstract]
      OR antibiotic*[Title/Abstract]
      OR antimicrobial*[Title/Abstract]
      OR antifungal*[Title/Abstract]
      OR prescribing[Title/Abstract]
      OR de-escalat*[Title/Abstract]
      OR deescalat*[Title/Abstract]
      OR "duration of therapy"[Title/Abstract]
      OR "days of therapy"[Title/Abstract]
      OR vancomycin[Title/Abstract]
      OR piperacillin*[Title/Abstract]
      OR "pip-tazo"[Title/Abstract]
      OR meropenem[Title/Abstract]
      OR imipenem[Title/Abstract]
      OR ertapenem[Title/Abstract]
      OR carbapenem*[Title/Abstract]
      OR ceftriaxone[Title/Abstract]
      OR cefepime[Title/Abstract]
      OR ceftazidime[Title/Abstract]
      OR cefazolin[Title/Abstract]
      OR cefadroxil[Title/Abstract]
      OR cephalosporin*[Title/Abstract]
      OR ciprofloxacin[Title/Abstract]
      OR levofloxacin[Title/Abstract]
      OR fluoroquinolon*[Title/Abstract]
      OR azithromycin[Title/Abstract]
      OR linezolid[Title/Abstract]
      OR daptomycin[Title/Abstract]
      OR metronidazole[Title/Abstract]
      OR clindamycin[Title/Abstract]
      OR "trimethoprim-sulfamethoxazole"[Title/Abstract]
      OR cotrimoxazole[Title/Abstract]
      OR colistin[Title/Abstract]
      OR ceftaroline[Title/Abstract]
      OR ceftolozane[Title/Abstract]
      OR cefiderocol[Title/Abstract]
      OR nitrofurantoin[Title/Abstract]
      OR fosfomycin[Title/Abstract]
      OR fidaxomicin[Title/Abstract]
      OR penicillin*[Title/Abstract]
      OR "beta-lactam"[Title/Abstract]
      OR "beta lactam"[Title/Abstract]
    )
  )
  OR
  (
    "Anti-Bacterial Agents/adverse effects"[MAJR]
    OR "Anti-Bacterial Agents/therapeutic use"[MAJR]
  )
  OR
  (
    (
      "versus"[Title]
      OR vs[Title]
      OR adoption[Title]
      OR uptake[Title]
      OR prophylaxis[Title]
    )
    AND
    (
      treatment[Title]
      OR therapy[Title]
      OR infection*[Title]
      OR bloodstream[Title]
      OR bacteremia[Title]
      OR bacteraemia[Title]
      OR pneumonia[Title]
      OR endocarditis[Title]
    )
    AND
    (
      vancomycin[Title]
      OR piperacillin*[Title]
      OR "pip-tazo"[Title]
      OR "pip/tazo"[Title]
      OR piptazo[Title]
      OR tazobactam[Title]
      OR meropenem[Title]
      OR imipenem[Title]
      OR ertapenem[Title]
      OR doripenem[Title]
      OR carbapenem*[Title]
      OR ceftriaxone[Title]
      OR cefepime[Title]
      OR ceftazidime[Title]
      OR cefazolin[Title]
      OR cefotaxime[Title]
      OR cephalexin[Title]
      OR cefalexin[Title]
      OR cefadroxil[Title]
      OR cephalosporin*[Title]
      OR ciprofloxacin[Title]
      OR levofloxacin[Title]
      OR moxifloxacin[Title]
      OR fluoroquinolon*[Title]
      OR azithromycin[Title]
      OR linezolid[Title]
      OR daptomycin[Title]
      OR gentamicin[Title]
      OR tobramycin[Title]
      OR amikacin[Title]
      OR aminoglycoside*[Title]
      OR amoxicillin[Title]
      OR ampicillin[Title]
      OR metronidazole[Title]
      OR clindamycin[Title]
      OR doxycycline[Title]
      OR "trimethoprim-sulfamethoxazole"[Title]
      OR cotrimoxazole[Title]
      OR "co-trimoxazole"[Title]
      OR colistin[Title]
      OR polymyxin*[Title]
      OR aztreonam[Title]
      OR ceftaroline[Title]
      OR ceftolozane[Title]
      OR cefiderocol[Title]
      OR nitrofurantoin[Title]
      OR fosfomycin[Title]
      OR fidaxomicin[Title]
      OR nafcillin[Title]
      OR oxacillin[Title]
      OR penicillin*[Title]
      OR "beta-lactam"[Title]
      OR "beta lactam"[Title]
    )
  )
  OR
  (
    antifungal*[Title]
    AND
    (
      "Clin Microbiol Infect"[Journal]
      OR "Clinical Microbiology and Infection"[Journal]
      OR "CMI Commun"[Journal]
      OR "CMI Communications"[Journal]
      OR "Clin Infect Dis"[Journal]
      OR "Clinical Infectious Diseases"[Journal]
      OR "Open Forum Infect Dis"[Journal]
      OR "Open Forum Infectious Diseases"[Journal]
      OR "Lancet Infect Dis"[Journal]
      OR "N Engl J Med"[Journal]
      OR "New England Journal of Medicine"[Journal]
    )
  )
  OR
  (
    azithromycin[Title]
    AND
    (
      wheez*[Title]
      OR preschool*[Title]
    )
    AND
    (
      "N Engl J Med"[Journal]
      OR "New England Journal of Medicine"[Journal]
      OR "JAMA"[Journal]
    )
  )
  OR
  (
    (
      oseltamivir[Title]
      OR baloxavir[Title]
      OR zanamivir[Title]
      OR peramivir[Title]
      OR remdesivir[Title]
      OR nirmatrelvir[Title]
      OR molnupiravir[Title]
    )
    AND
    (
      "Randomized Controlled Trial"[Publication Type]
      OR "Systematic Review"[Publication Type]
      OR "Meta-Analysis"[Publication Type]
      OR randomized[Title]
      OR randomised[Title]
    )
    AND
    (
      "Lancet"[Journal]
      OR "Lancet Infect Dis"[Journal]
      OR "N Engl J Med"[Journal]
      OR "New England Journal of Medicine"[Journal]
      OR "JAMA"[Journal]
    )
  )
  OR
  (
    (
      "electronic prescribing"[Title/Abstract]
      OR "e-prescribing"[Title/Abstract]
      OR eprescribing[Title/Abstract]
    )
    AND
    (
      antibiotic*[Title/Abstract]
      OR antimicrobial*[Title/Abstract]
      OR stewardship[Title/Abstract]
      OR "drug allergy"[Title/Abstract]
      OR "drug-allergy"[Title/Abstract]
    )
  )
)

NOT
(
  (animals[MeSH] NOT humans[MeSH])
  OR case reports[Publication Type]
  OR Comment[Publication Type]
  OR Editorial[Publication Type]
  OR Letter[Publication Type]
  OR "Newspaper Article"[Publication Type]
  OR "case series"[Title]
  OR "a case of"[Title]
  OR "case report"[Title]
  OR "we report a"[Title]
  OR "first case"[Title]
  OR "Eur J Case Rep Intern Med"[Journal]
  OR "Animals (Basel)"[Journal]
  OR "Vet Sci"[Journal]
  OR "Front Vet Sci"[Journal]
  OR "BMC Vet Res"[Journal]
  OR "J Am Vet Med Assoc"[Journal]
  OR "J Dairy Sci"[Journal]
  OR "Poult Sci"[Journal]
  OR "Vet Microbiol"[Journal]
  OR "Prev Vet Med"[Journal]
  OR "Animal Microbiome"[Journal]
  OR veterinary[Title]
  OR veterinarian[Title]
  OR poultry[Title]
  OR "disk diffusion"[Title/Abstract]
  OR "disc diffusion"[Title/Abstract]
  OR broiler[Title]
  OR livestock[Title]
  OR zebrafish[Title]
  OR canine[Title]
  OR feline[Title]
  OR weanling[Title]
  OR "dairy cow"[Title]
  OR "dairy cattle"[Title]
  OR
  (
    (
      "Microbiol Spectr"[Journal]
      OR "Microbiology spectrum"[Journal]
    )
    NOT
    (
      stewardship[Title/Abstract]
      OR "diagnostic stewardship"[Title/Abstract]
    )
  )
  OR
  (
    (
      "hand hygiene"[Title]
      OR "personal protective equipment"[Title]
      OR "contact precautions"[Title]
      OR CLABSI[Title]
      OR CAUTI[Title]
    )
    NOT
    (
      stewardship[Title/Abstract]
      OR antibiotic*[Title/Abstract]
      OR antimicrobial*[Title/Abstract]
    )
  )
)'
WHERE name ILIKE '%antimicrobial stewardship%';
