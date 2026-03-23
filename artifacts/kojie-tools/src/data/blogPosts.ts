export interface BlogPostType {
  slug: string;
  title: string;
  category: string;
  readTime: string;
  excerpt: string;
  tags: string[];
  content: string;
  image: string;
  imageAlt: string;
  toolCta?: { label: string; text: string; path: string };
}

export const BLOG_POSTS: BlogPostType[] = [
  {
    slug: "marssim-software-2026",
    title: "The Only Purpose-Built MARSSIM Final Status Survey Software in 2026",
    category: "Software",
    readTime: "8 min read",
    excerpt: "There are ~4,000 active NRC material licenses in the US. Every one will need a MARSSIM Final Status Survey before license termination. Until now, everyone was using Excel. Here's why that has to change.",
    tags: ["MARSSIM", "FSS Software", "Nuclear Decommissioning", "NRC", "NUREG-1575"],
    image: "/kojie-tools/blog-marssim-software.png",
    imageAlt: "Radiation Protection Surveyor scanning surfaces in a decommissioned nuclear research facility",
    toolCta: { label: "Try the free MARSSIM WRS test calculator:", text: "WRS Test Calculator →", path: "/wrs-calculator" },
    content: `
<h2>The State of MARSSIM Software in 2026</h2>
<p>Ask any Radiation Protection Surveyor (RPS) how they manage their MARSSIM Final Status Survey data, and you'll get the same answer: <strong>Microsoft Excel</strong>. Maybe a Word document for the report. If they're feeling adventurous, maybe a shared SharePoint folder.</p>
<p>This is remarkable. The US nuclear decommissioning market is worth over $50 billion. The NRC has roughly 4,000 active material licenses. Every single one of them will eventually need to complete a MARSSIM-compliant FSS to terminate that license. And the primary tool for managing this process is a 30-year-old spreadsheet application.</p>
<p>The consequences of this technology gap are real and measurable. Facilities stay on active NRC licenses — paying annual license fees — for months or years longer than necessary because FSS documentation doesn't meet NRC quality standards on first submission. WRS calculations are done incorrectly (tie correction is routinely missed). H-3 survey methods are improperly specified. Survey unit boundaries shift between survey design and data collection without documentation. And when the NRC asks for revisions, the entire process starts over.</p>

<h2>What MARSSIM Actually Requires</h2>
<p>NUREG-1575, Rev. 1 (MARSSIM) is a 500+ page document that defines the multi-agency approach to radiation surveys for the purpose of demonstrating compliance with unrestricted release criteria. It was developed jointly by the NRC, EPA, DoE, and DoD, and it is the standard regulatory framework for essentially all nuclear facility decommissioning in the United States.</p>
<p>The MARSSIM process requires:</p>
<ul>
<li>Survey unit classification (Class 1, 2, or 3) based on prior use history and initial characterization</li>
<li>Survey design with statistically determined sample sizes (α = 0.05, β = 0.05 by default)</li>
<li>Comparison to site-specific or generic Derived Concentration Guideline Levels (DCGL_W and DCGL_EMC)</li>
<li>Background reference area establishment and measurement</li>
<li>The Wilcoxon Rank Sum (WRS) test or Sign test for each survey unit</li>
<li>Minimum Detectable Concentration (MDC) verification for each instrument/method</li>
<li>Complete FSS report with all data tables, statistical results, and ALARA demonstration</li>
</ul>
<p>None of this is amenable to ad-hoc Excel management. The data relationships — between survey units, reference areas, background measurements, and DCGL values — are inherently relational. The WRS test requires careful rank calculation with proper tie handling. And the FSS report has to be traceable, reproducible, and complete enough to satisfy NRC review.</p>

<h2>Why No One Built This Before</h2>
<p>The nuclear decommissioning software market is small by tech industry standards. There are perhaps 500 firms in the US actively doing D&D work at any given time. The market for MARSSIM-specific software, as opposed to general-purpose health physics or environmental data management software, is even smaller.</p>
<p>Existing software in the broader health physics space (like RSO Plus, RADSAFE, or various LIMS solutions) can store measurement data, but none of them are built around the MARSSIM workflow specifically. They don't know what a WRS test is. They don't understand the difference between a Class 1 and Class 3 survey unit. They can't validate that you're using LSC for H-3 measurements instead of an invalid scan method.</p>
<p>The result is a genuine market gap: a specialized, high-stakes regulatory process with no purpose-built software solution.</p>

<h2>What Kojie AI Does Differently</h2>
<p>Kojie AI was built from the ground up for MARSSIM. The data model reflects the actual MARSSIM workflow: survey units exist in a building context, are classified by class, are associated with specific isotopes and measurement methods, and link to background reference areas.</p>
<p>The platform enforces regulatory requirements at the data entry level. You cannot specify a scan survey method for H-3 measurements — the system won't allow it. You cannot enter measurements for a survey unit before the DCGL is established. You get an automated WRS test with proper tie correction (not the simplified version most Excel templates use) the moment you've entered enough measurements.</p>
<p>But the most distinctive feature is the <strong>4-agent AI consensus system</strong>. Every critical determination — survey unit pass/fail, remediation trigger, FSS report generation — is reviewed by four AI models simultaneously: SecuritySentinel (Grok), AiOracle (GPT-4o), DataWizard (Gemini), and ComplianceChief (Claude). All four must agree before the determination is accepted. If there's disagreement, a Sovereign 144 override review is triggered.</p>
<p>This isn't AI for its own sake. It's a genuine quality assurance mechanism that mirrors the multi-discipline review process that sophisticated nuclear D&D projects already use, but makes it available for projects that can't afford a full review team for every measurement interpretation.</p>

<h2>The Path Forward</h2>
<p>Nuclear decommissioning is accelerating. Research reactors built in the 1960s and 1970s are reaching end-of-life. University labs with decades of radioactive material use are being repurposed. Hospitals are consolidating nuclear medicine programs. The NRC license termination queue is going to grow significantly in the next decade.</p>
<p>Purpose-built MARSSIM software isn't a nice-to-have. For a field where a single documentation error can cost months of delay and tens of thousands of dollars, it's a necessity. Kojie AI is the first platform to solve this problem completely.</p>
    `.trim(),
  },
  {
    slug: "dcgl-calculator-guide",
    title: "DCGL Calculator for C-14 and H-3: NRC Unrestricted Release Criteria Explained",
    category: "Technical Guide",
    readTime: "10 min read",
    excerpt: "Every nuclear decommissioning survey requires comparison to a DCGL_W. For research laboratories, C-14 and H-3 are the dominant isotopes. Here's exactly how DCGLs are calculated and what values to use.",
    tags: ["DCGL", "C-14", "H-3", "Tritium", "10 CFR 20.1402", "NUREG-1757", "Nuclear Decommissioning"],
    image: "/kojie-tools/blog-dcgl-calculator.png",
    imageAlt: "Nuclear laboratory radiation measurement instruments — dosimeter, scintillation detector, LSC counter",
    toolCta: { label: "Calculate DCGL_W for your isotope:", text: "Open DCGL Calculator →", path: "/dcgl-calculator" },
    content: `
<h2>What is a DCGL?</h2>
<p>A <strong>Derived Concentration Guideline Level (DCGL)</strong> is the surface activity concentration corresponding to the applicable dose criterion for radiological release. In plain language: it's the number your survey measurements have to be below for your facility to get NRC license termination approval.</p>
<p>The NRC's unrestricted release criterion under <strong>10 CFR 20.1402</strong> is 25 mrem/year total effective dose equivalent (TEDE) to a hypothetical member of the public from all residual radioactivity at the facility. The DCGL translates this dose criterion into a measurable surface activity number in units of <strong>dpm/100cm²</strong> (disintegrations per minute per 100 square centimeters).</p>
<p>There are two types of DCGL:</p>
<ul>
<li><strong>DCGL_W</strong> (Weighted) — Used for the Wilcoxon Rank Sum test. It applies to the average contamination level across the survey unit. This is the primary DCGL for MARSSIM survey clearance.</li>
<li><strong>DCGL_EMC</strong> (Elevated Measurement Comparison) — Used to flag individual measurements that are significantly elevated above DCGL_W. Any single measurement exceeding DCGL_EMC triggers automatic failure regardless of the WRS test result.</li>
</ul>

<h2>How DCGL_W is Calculated</h2>
<p>The calculation follows the formula:</p>
<blockquote>DCGL_W = Dose Criterion / Dose Conversion Factor (DCF)</blockquote>
<p>The dose conversion factor accounts for all exposure pathways: external gamma exposure, inhalation of resuspended material, inadvertent ingestion of surface contamination, and dermal exposure. These pathways are scenario-specific — a former lab bench scenario has different DCFs than an outdoor soil scenario.</p>
<p>NUREG-1757, Volume 2 ("Consolidated Decommissioning Guidance: Characterization, Survey, and Determination of Radiological Criteria") provides pre-calculated DCGL values for hundreds of isotopes under standard scenarios. For research laboratory buildings, these generic values are typically used as a starting point and may be adjusted with site-specific dose modeling.</p>

<h2>Carbon-14 DCGL Values</h2>
<p>Carbon-14 (C-14) is the dominant isotope in most university research laboratory decommissioning projects. It's used extensively in biochemistry, biology, and medical research as a radiotracer.</p>
<p>The generic DCGL_W for C-14 in a research laboratory scenario is typically:</p>
<ul>
<li><strong>DCGL_W = 5,000 dpm/100cm²</strong> (unrestricted release, NRC)</li>
<li>DCGL_EMC = typically 2× to 3× DCGL_W (site-specific, typically 10,000–15,000 dpm/100cm²)</li>
</ul>
<p>C-14 is a soft beta emitter (Emax = 156 keV). It is <strong>detectable by direct scan</strong> using a thin-window GM detector or proportional counter, though the low energy means scanning must be done at slow speeds with the detector very close to the surface. Smear surveys followed by LSC analysis are also commonly used for C-14, particularly for surfaces where contact surveying is difficult.</p>
<p>C-14's 5,730-year half-life means it essentially does not decay on any human-relevant timescale. What goes into a surface stays there. This makes C-14 decommissioning surveys particularly important to get right.</p>

<h2>Tritium (H-3) DCGL Values — Critical Differences</h2>
<p>Tritium (H-3) is the second most common isotope in research laboratory decommissioning. It's used extensively in receptor binding assays, DNA synthesis studies, and other biological research applications.</p>
<p>The generic DCGL_W for H-3 in a research laboratory scenario is:</p>
<ul>
<li><strong>DCGL_W = 15,000 dpm/100cm²</strong> (unrestricted release, NRC)</li>
<li>DCGL_EMC = typically 2× DCGL_W (30,000 dpm/100cm²)</li>
</ul>
<p>The higher DCGL for H-3 compared to C-14 reflects H-3's lower radiological hazard — it's a very low energy beta emitter (Emax = 18.6 keV) with essentially no external dose contribution. The primary pathway is ingestion and inhalation of tritiated water vapor.</p>

<h2>The H-3 Scanning Prohibition — Why It Matters</h2>
<p>This is the most common error in H-3 decommissioning surveys: <strong>H-3 cannot be detected by direct scan methods</strong>. Period.</p>
<p>The maximum beta energy of H-3 is only 18.6 keV. This radiation cannot penetrate even the thinnest detector window (typically a mylar window at 0.8 mg/cm²). If you put a GM pancake probe or a proportional counter on a surface contaminated with H-3 and move it around, you will read zero counts from the H-3 contamination. You might detect background radiation, but you will not detect the H-3.</p>
<p>All H-3 surface activity measurements must use <strong>Liquid Scintillation Counting (LSC)</strong> of smear or wipe samples. The smear sample picks up transferable surface contamination; the smear is then placed in LSC cocktail and counted in an LSC analyzer. The counting efficiency for H-3 in a well-optimized LSC system is typically 40–60%.</p>
<p>An FSS report that claims H-3 measurements by direct scan will be rejected by the NRC. This is not a technicality — it's a fundamental measurement physics issue that invalidates the data entirely.</p>

<h2>Site-Specific vs. Generic DCGLs</h2>
<p>The DCGL values above are generic reference values. Your specific project may use different values based on:</p>
<ul>
<li>Site-specific dose modeling (RESRAD or equivalent code)</li>
<li>Agreement State requirements (Kansas KDHE K.A.R. 28-35 may have specific guidance)</li>
<li>Building-specific scenarios (HVAC, occupancy patterns, future use assumptions)</li>
<li>Multiple isotope mixture adjustments (unity rule when multiple isotopes are present)</li>
</ul>
<p>Any site-specific DCGL values must be approved by the NRC (or applicable Agreement State) before they are used in the FSS. Use generic NUREG-1757 values unless you have explicit regulatory approval for site-specific values.</p>

<h2>Using the DCGL Calculator</h2>
<p>The free DCGL Calculator above lets you compare your measurement against DCGL_W for C-14, H-3, and other common isotopes. It scales the DCGL_W for your actual survey area (since DCGL_W is defined per 100cm², a 50cm² smear requires proportional adjustment), and gives you an immediate pass/fail with margin calculation.</p>
<p>For actual regulatory submission, always verify DCGL values with your RPS and applicable regulatory authority. The calculator is a useful field tool and training aid, but the FSS report itself requires formally approved DCGL values.</p>
    `.trim(),
  },
  {
    slug: "nuclear-decommissioning-quantity-surveyor",
    title: "Why Nuclear Decommissioning Projects Fail: The Missing Quantity Surveyor",
    category: "Industry Analysis",
    readTime: "7 min read",
    excerpt: "Nuclear D&D contractors are radiation experts. They are rarely cost management experts. The result: projects that run 30–50% over budget. Here's what a Quantity Surveyor does in a decommissioning context — and why the industry desperately needs them.",
    tags: ["Nuclear Decommissioning", "Quantity Surveying", "D&D Cost Estimating", "Progress Claims", "NRC", "Nuclear QS"],
    image: "/kojie-tools/blog-nuclear-qs.png",
    imageAlt: "Workers in protective suits decommissioning a nuclear research laboratory facility",
    content: `
<h2>The Nuclear D&D Cost Problem</h2>
<p>Nuclear decommissioning projects have a well-documented cost overrun problem. The Government Accountability Office has reported repeatedly that DOE decommissioning projects routinely exceed initial estimates by 30% or more. For commercial NRC licensees — universities, hospitals, research facilities — the problem is less visible but equally real.</p>
<p>A typical university research lab decommissioning contract might be priced at $300,000–$500,000. It's common for actual costs to run 30–50% above the original quote by the time the project is complete. Scope creep, unexpected contamination, NRC documentation revisions, equipment rental overruns — all of these eat into contractor margins while facilities face unexpected additional costs.</p>
<p>Why does this happen so consistently? Because the nuclear D&D industry is staffed with radiation professionals, not cost professionals.</p>

<h2>What a Quantity Surveyor Does</h2>
<p>A <strong>Quantity Surveyor (QS)</strong> is a construction cost management professional. In traditional construction, the QS is responsible for:</p>
<ul>
<li>Preparing Bills of Quantities (BOQ) — detailed cost estimates broken down by work item</li>
<li>Preparing tender documents and evaluating contractor bids</li>
<li>Managing progress claims — certifying what percentage of each work item is complete</li>
<li>Assessing variations (scope changes) and their cost impact</li>
<li>Preparing the final account — the complete cost reconciliation at project completion</li>
</ul>
<p>The QS is the financial backbone of a construction project. Every major construction contract has one (or multiple). They're considered essential. They catch scope creep before it becomes a cost crisis. They provide an objective third-party assessment of progress that both client and contractor can rely on.</p>
<p>Nuclear decommissioning projects have almost none of this.</p>

<h2>The Intersection of Nuclear and QS</h2>
<p>Nuclear D&D is, at its core, a construction project. There are workers performing physical tasks in a building. There are quantities of material to be removed, surfaces to be decontaminated, equipment to be surveyed. There are clearly defined work scopes with measurable completion criteria.</p>
<p>Yet the nuclear D&D industry treats cost management as an afterthought. Progress claims are often submitted based on percentage-complete estimates with little supporting documentation. Bills of Quantities are prepared (if at all) by the contractor, not an independent QS. There is no independent certification of what work has actually been done before payment is made.</p>
<p>This is a systemic governance failure that costs facilities significant money and creates adversarial relationships between clients and contractors when disputes arise about what was included in the original scope.</p>

<h2>What QS in Nuclear D&D Looks Like in Practice</h2>
<p>At the Collins Federal Services / Kojie AI model applied at KUMC's Smith-East Lab, the QS function includes:</p>
<ul>
<li><strong>Detailed BOQ</strong>: Line items for every major work component — characterization surveys, decontamination by surface type and classification, equipment removal, waste packaging and manifesting, final status surveys, reporting — with units, quantities, and unit rates</li>
<li><strong>5-Tranche Payment Structure</strong>: Milestone-based payments (T1=15%, T2=25%, T3=30%, T4=20%, T5=10%) tied to objectively verifiable project milestones rather than subjective percent-complete claims</li>
<li><strong>Progress Claim Certification</strong>: AI-assisted review of each progress claim against BOQ completion data, with 4-agent consensus required before certification</li>
<li><strong>Variation Management</strong>: All scope changes formally documented, priced, and approved before work proceeds</li>
</ul>
<p>This structure changes the entire dynamic of the project. Both client and contractor know exactly what was agreed, what has been completed, and what remains. There are no surprises at project completion.</p>

<h2>The AI Advantage in Nuclear QS</h2>
<p>Traditional QS work is labor-intensive and expert-dependent. In a specialized field like nuclear D&D, finding a QS with both quantity surveying credentials and nuclear decommissioning knowledge is extremely difficult. Kojie AI bridges this gap.</p>
<p>The platform's 4-agent AI consensus system (GPT-4o, Claude, Gemini, Grok) provides expert review of progress claims, variation assessments, and cost reports. An AI trained on nuclear decommissioning regulatory requirements, MARSSIM methodology, NRC reporting standards, and quantity surveying principles can do in minutes what would take a specialized human expert hours — and with four independent AI agents checking each other's work.</p>
<p>This doesn't replace the RPS or the project manager. It augments them with financial and cost management capability that they typically don't have and can't afford to hire for smaller projects.</p>

<h2>The Market Opportunity</h2>
<p>The US nuclear decommissioning market is dominated by large DOE projects that have professional project controls built in. But the commercial NRC licensee market — universities, hospitals, research facilities, industrial users — largely does not. These facilities spend $200,000–$5,000,000 on decommissioning without any independent cost oversight.</p>
<p>A QS function for nuclear D&D is not a luxury for large projects only. It's a necessity for any project where the client needs to be confident they're paying for what they agreed to — and not a dollar more.</p>
    `.trim(),
  },
  {
    slug: "marssim-wilcoxon-rank-sum-test",
    title: "MARSSIM Wilcoxon Rank Sum Test: Step-by-Step Guide + Free Calculator",
    category: "Technical Guide",
    readTime: "12 min read",
    excerpt: "The WRS test is the statistical backbone of every MARSSIM Final Status Survey. Most RPS professionals use it without fully understanding it — which leads to errors that can invalidate an entire survey. Here's the complete guide.",
    tags: ["Wilcoxon Rank Sum Test", "WRS Test", "MARSSIM", "NUREG-1575", "Nuclear Statistics", "FSS Clearance", "Radiation Survey"],
    image: "/kojie-tools/blog-wrs-test.png",
    imageAlt: "Statistical radiation survey data visualization showing measurement distributions for WRS analysis",
    toolCta: { label: "Run the WRS test on your own data:", text: "Open WRS Calculator →", path: "/wrs-calculator" },
    content: `
<h2>Why the WRS Test?</h2>
<p>The Wilcoxon Rank Sum (WRS) test is a <strong>non-parametric statistical test</strong> that compares two independent groups of measurements to determine whether one is significantly larger than the other. In the MARSSIM context, it compares survey unit measurements to background reference measurements to determine if the survey unit has been adequately cleaned to background levels.</p>
<p>MARSSIM specifies the WRS test (rather than a parametric test like the t-test) for two important reasons:</p>
<ul>
<li><strong>Non-normality</strong>: Radiological measurements in decommissioning surveys are often not normally distributed. They tend to be log-normally distributed and may have outliers from elevated areas. The WRS test doesn't assume normality.</li>
<li><strong>Robustness</strong>: The WRS test is robust to measurement outliers. A single very high measurement will shift the rank-sum but won't dominate the statistic the way it would in a mean-based test.</li>
</ul>
<p>The test is specified in NUREG-1575 (MARSSIM), Chapter 5, and its application is non-negotiable for Class 1 survey units requiring unrestricted release.</p>

<h2>Setting Up the Test: Reference Area and Survey Unit</h2>
<p>The WRS test requires two datasets:</p>
<ul>
<li><strong>Background Reference Area (R)</strong> — n measurements from an area that was never contaminated and represents the ambient background radiation level for the facility. Must be chosen carefully to match the same building materials and measurement geometry as the survey unit.</li>
<li><strong>Survey Unit (S)</strong> — m measurements from the area being evaluated for clearance.</li>
</ul>
<p>Sample sizes n and m are determined during survey design, not during data collection. MARSSIM Table 5.3 provides minimum sample sizes based on the desired Type I error rate (α, typically 0.05) and Type II error rate (β, typically 0.05), and the minimum detectable DCGL fraction (Δ/σ). For typical survey designs, n ≥ 10 and m ≥ 10, though Class 1 surveys of highly contaminated areas may require significantly more measurements.</p>

<h2>Step-by-Step WRS Calculation</h2>
<p><strong>Step 1: Collect measurements</strong>. Gather n background measurements (R₁, R₂, ..., Rₙ) and m survey unit measurements (S₁, S₂, ..., Sₘ). All measurements should be in the same units (typically dpm/100cm² for surface activity).</p>
<p><strong>Step 2: Combine and rank</strong>. Pool all N = n + m measurements together and rank them from smallest (rank 1) to largest (rank N). For tied values, assign the average rank (midrank). For example, if values at ranks 5, 6, and 7 are all equal, assign each the rank 6 = (5+6+7)/3.</p>
<p><strong>Step 3: Calculate W_s</strong>. Sum the ranks assigned to the survey unit measurements only:</p>
<blockquote>W_s = Σ (ranks of all survey unit measurements)</blockquote>
<p><strong>Step 4: Calculate the expected value and variance</strong> under the null hypothesis (survey unit = background):</p>
<blockquote>
μ_W = m(N+1)/2<br/>
σ²_W = nm(N+1)/12 × (1 - Σ(tᵢ³ - tᵢ)/(N(N²-1)))
</blockquote>
<p>The second term is the tie correction factor, where tᵢ is the number of tied values at each tied rank. <strong>This correction is frequently omitted in Excel-based calculations and is one of the most common errors in practice.</strong></p>
<p><strong>Step 5: Compute the Z-statistic</strong>:</p>
<blockquote>Z = (W_s - μ_W) / σ_W</blockquote>
<p><strong>Step 6: Compare to critical value</strong>. At α = 0.05 (one-sided), the critical Z is 1.645. If Z ≤ 1.645, the survey unit passes. If Z > 1.645, the survey unit fails.</p>
<p>Equivalently, compute the critical W:</p>
<blockquote>W_critical = μ_W + 1.645 × σ_W</blockquote>
<p>Pass if W_s ≤ W_critical. Fail if W_s > W_critical.</p>

<h2>Common WRS Test Errors</h2>
<p>In practice, these are the errors that most commonly invalidate WRS test results in FSS reports:</p>
<ul>
<li><strong>Missing tie correction</strong>: The most common error. If your measurements have any tied values (common with rounded or quantized data), the uncorrected variance is wrong. The result is a slightly inflated critical value, which means some surveys that should fail will pass.</li>
<li><strong>Wrong α value</strong>: Using α = 0.10 (Z_critical = 1.28) instead of the MARSSIM-specified α = 0.05 (Z_critical = 1.645) will result in false passes on surveys that should fail.</li>
<li><strong>Background area mismatch</strong>: Using background data from a different building material, floor type, or measurement geometry than the survey unit. The WRS test is comparing two populations — if they're not comparable to begin with, the test result is meaningless.</li>
<li><strong>Insufficient sample sizes</strong>: Using fewer measurements than the survey design specified (n or m less than the minimum). This reduces statistical power and may result in false passes.</li>
<li><strong>Applying WRS to Class 3 areas</strong>: The WRS test is for Class 1 survey units. Class 2 and Class 3 areas may use the simpler Sign test. Applying WRS everywhere increases work without regulatory benefit.</li>
</ul>

<h2>When to Use Sign Test Instead</h2>
<p>MARSSIM also specifies the <strong>Sign test</strong> as an alternative statistical test, particularly for Class 2 and Class 3 survey units. The Sign test simply compares whether fewer than the critical number of survey unit measurements exceed the DCGL_W. It's much simpler to calculate but has less statistical power.</p>
<p>The Sign test is appropriate when the number of measurements that exceed DCGL_W is very small. MARSSIM provides a table (Table 5.5) of critical values for the Sign test based on sample size and α.</p>

<h2>DCGL_EMC: The Other Test</h2>
<p>In addition to the WRS test, every individual measurement in a survey unit must be compared to the DCGL_EMC (Elevated Measurement Comparison). The DCGL_EMC is a higher threshold — typically 2× to 3× DCGL_W — that identifies individual measurements that are so high they indicate residual contamination that can't be averaged away.</p>
<p>If any single measurement exceeds DCGL_EMC, the survey unit fails <strong>regardless of the WRS test result</strong>. This is the NRC's protection against "gaming" the average by diluting very high readings with many low readings.</p>

<h2>Documenting the WRS Test in Your FSS Report</h2>
<p>The FSS report must include, for each survey unit:</p>
<ul>
<li>The complete list of all background measurements with their ranks</li>
<li>The complete list of all survey unit measurements with their ranks</li>
<li>The calculated W_s value</li>
<li>The expected value μ_W and standard deviation σ_W</li>
<li>The Z-statistic</li>
<li>The critical value (W_critical or Z_critical) at the specified α</li>
<li>The pass/fail determination with conclusion</li>
<li>Any DCGL_EMC comparisons</li>
</ul>
<p>This documentation must be clear enough that an NRC reviewer can re-derive the WRS test result from the raw data. Missing or unclear documentation is a common cause of NRC information requests (IRs) that delay license termination.</p>
    `.trim(),
  },
  {
    slug: "nrc-license-termination-checklist",
    title: "NRC License Termination: The 14-Step Checklist (10 CFR 20.1402)",
    category: "Regulatory",
    readTime: "9 min read",
    excerpt: "Terminating an NRC materials license requires navigating 10 CFR 20.1402, MARSSIM survey requirements, ALARA demonstrations, and state coordination. Most facilities get stuck somewhere in this process. Here's the complete roadmap.",
    tags: ["NRC License Termination", "10 CFR 20.1402", "Nuclear Decommissioning Checklist", "NRC Materials License", "KDHE", "Decommissioning Plan", "MARSSIM"],
    image: "/kojie-tools/blog-license-termination.png",
    imageAlt: "Official NRC license termination documents being signed at a regulatory office",
    content: `
<h2>Understanding NRC License Termination</h2>
<p>Under 10 CFR 30.36, NRC material licensees must formally terminate their license when they no longer need it. You can't simply stop using radioactive material and let the license lapse — the NRC requires documented decommissioning that demonstrates the facility meets unrestricted release criteria under <strong>10 CFR 20.1402</strong> (or restricted release under 10 CFR 20.1403, which is rarely sought).</p>
<p>The unrestricted release criterion is straightforward on paper: residual radioactivity at the facility must not cause a dose greater than 25 mrem/year TEDE to any member of the public. In practice, demonstrating this requires a comprehensive MARSSIM-compliant Final Status Survey, documented decontamination, and a complete submission package to the NRC.</p>
<p>Facilities routinely underestimate how long this takes. A university lab that expects 6 months from "we're done using C-14" to "license terminated" typically takes 12–24 months if they're not well-prepared. Here's the complete checklist.</p>

<h2>The 14-Step NRC License Termination Process</h2>

<h3>Step 1: License Review and Inventory Reconciliation</h3>
<p>Before any decommissioning work begins, reconcile your radioactive material inventory with your license. All licensed material must be accounted for: transferred to authorized recipients, decayed to background (for short-lived isotopes), or disposed of through licensed vendors. Document all transfers with manifests and receipts.</p>
<p>For C-14 and H-3 (the dominant isotopes in most research lab decommissioning), most of the material in use will have been incorporated into biological samples, waste, or discharged to the sanitary sewer (within licensed limits). The survey is about residual contamination on surfaces, not material in liquid or solid waste streams.</p>

<h3>Step 2: Submit Decommissioning Funding Plan (if required)</h3>
<p>If your license required a decommissioning funding plan (DFP) — typically required for licenses above certain possession limits — submit the final DFP showing adequate funds to complete decommissioning. For smaller research licenses, this step may not apply.</p>

<h3>Step 3: Notify the NRC of Decommissioning Initiation</h3>
<p>Under 10 CFR 30.36(d), licensees must notify the NRC within 60 days of initiating decommissioning. The notification should include the basis for initiating decommissioning and the schedule for completing the Final Status Survey and submitting the license termination request. For Agreement State licensees (like Kansas/KDHE), notify the Agreement State rather than the NRC directly.</p>

<h3>Step 4: Radiological Characterization Survey</h3>
<p>Conduct a thorough characterization survey of the facility. This is not the Final Status Survey — it's the pre-decommissioning baseline that identifies where contamination is, what isotopes are present, and at what levels. The characterization data drives:</p>
<ul>
<li>Survey unit classification (Class 1 areas with highest activity, Class 2 with lower activity, Class 3 with no expected contamination)</li>
<li>Decontamination scope and priorities</li>
<li>MARSSIM survey design (sample sizes, survey unit boundaries)</li>
<li>Waste volume and classification estimates</li>
</ul>

<h3>Step 5: MARSSIM Survey Design</h3>
<p>Develop the MARSSIM survey design document. This must be done <em>before</em> data collection, not after. The design specifies:</p>
<ul>
<li>Survey unit boundaries for all Class 1, 2, and 3 areas</li>
<li>Minimum sample sizes for each survey unit and reference area (α = 0.05, β = 0.05)</li>
<li>DCGL_W and DCGL_EMC values for each isotope (from NUREG-1757 or site-specific modeling)</li>
<li>Measurement methods (direct scan, smear, LSC) for each isotope and surface type</li>
<li>Statistical test selection (WRS test for Class 1, Sign test for Class 2/3)</li>
</ul>

<h3>Step 6: Decontamination</h3>
<p>Perform decontamination of all areas with activity above DCGL_W. Document every decontamination activity: date, area, method used, waste generated, before/after measurements. This documentation becomes part of the FSS report supporting material.</p>
<p>For C-14 surface contamination, typical decontamination methods include wet wiping with soap solution, abrasive scrubbing, and — for more severe contamination — surface removal (floor tile removal, drywall removal). For H-3 (tritium), decontamination is more challenging because HTO (tritiated water) can diffuse into concrete and tile. Surface washing may move contamination rather than remove it.</p>

<h3>Step 7: Final Status Survey (FSS) — Data Collection</h3>
<p>Conduct the Final Status Survey per the approved MARSSIM design. Each survey unit must be measured at the minimum number of locations specified in the survey design. Every measurement must be documented with location, instrument, reading, detector efficiency, and surveyor identity.</p>
<p>Critical: for H-3 measurements, <strong>all measurements must be by LSC of smear samples</strong>. No direct scan measurements for H-3 are acceptable. Any H-3 FSS data collected by scanning is invalid and will be rejected by the NRC.</p>

<h3>Step 8: Statistical Analysis — WRS and Sign Tests</h3>
<p>For each survey unit, run the appropriate statistical test against background reference data. Class 1 survey units require the WRS test. Class 2 and 3 may use the Sign test. All calculations must show the complete work — all ranks, the W_s statistic, expected value, variance, Z-statistic, and critical value comparison.</p>

<h3>Step 9: Elevated Measurement Comparison (DCGL_EMC)</h3>
<p>Compare every individual measurement to DCGL_EMC. Any single measurement above DCGL_EMC triggers immediate survey unit failure regardless of the WRS test result. Failed survey units require additional decontamination and re-survey.</p>

<h3>Step 10: ALARA Analysis</h3>
<p>The FSS report must include an ALARA (As Low As Reasonably Achievable) analysis demonstrating that further decontamination would not be justified by the radiation protection benefit achieved. This typically involves estimating the incremental dose reduction from additional decontamination and comparing it to the cost of that work.</p>

<h3>Step 11: Prepare Final Status Survey Report</h3>
<p>Compile the complete FSS report. Required contents:</p>
<ul>
<li>Facility description and use history</li>
<li>Survey design documentation (unit classifications, DCGL values, sample size justification)</li>
<li>Instrumentation calibration and QC records</li>
<li>Complete data tables for all survey units and reference areas</li>
<li>WRS and Sign test calculations for each survey unit</li>
<li>Decontamination documentation</li>
<li>ALARA analysis</li>
<li>Waste disposal records (manifests, disposal site confirmations)</li>
<li>Conclusion: all survey units meet 10 CFR 20.1402 criteria</li>
</ul>

<h3>Step 12: Submit License Termination Request</h3>
<p>Submit the FSS report and License Termination Request to the NRC (or Agreement State). The submission must explicitly request termination under 10 CFR 20.1402, reference the applicable NUREG guidance, and include all supporting documentation.</p>
<p>For Agreement State licensees (Kansas: KDHE), submit to the Kansas Department of Health and Environment, Bureau of Air and Radiation, Radiation Section. KDHE may conduct its own confirmatory survey before terminating the license.</p>

<h3>Step 13: NRC/State Review and Confirmatory Survey</h3>
<p>The NRC (or Agreement State) will review the FSS report and may conduct a confirmatory survey of selected areas. Information requests (IRs) are common — the NRC may ask for clarification on DCGL basis, additional data for specific survey units, or revised calculations. Responding promptly and completely to IRs is critical for minimizing delay.</p>

<h3>Step 14: License Termination Letter</h3>
<p>Upon successful review, the NRC (or Agreement State) issues a license termination letter. This is the official end of the license — the facility is released for unrestricted use. Keep the FSS report and all supporting documentation permanently; even after license termination, this documentation may be needed if contamination is discovered in the future.</p>

<h2>How Long Does This Take?</h2>
<p>For a small research lab with C-14 and H-3 (and no reactor or high-activity sealed sources), the typical timeline is:</p>
<ul>
<li>Months 1–3: Characterization, survey design, initial decontamination</li>
<li>Months 3–6: FSS data collection and analysis</li>
<li>Months 6–8: FSS report preparation and submission</li>
<li>Months 8–18: NRC review and IR response</li>
<li>Month 18–24: License termination</li>
</ul>
<p>With complete and accurate documentation — particularly the MARSSIM statistical calculations — NRC review time can be significantly shortened. The most common cause of delay is incomplete or incorrect WRS test documentation that requires information requests and resubmission.</p>
    `.trim(),
  },
];
