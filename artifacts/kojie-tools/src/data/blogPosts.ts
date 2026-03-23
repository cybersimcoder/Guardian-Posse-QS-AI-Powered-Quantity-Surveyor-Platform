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

<h2>What Kojie Does Differently</h2>
<p>Kojie was built from the ground up for MARSSIM. The data model reflects the actual MARSSIM workflow: survey units exist in a building context, are classified by class, are associated with specific isotopes and measurement methods, and link to background reference areas.</p>
<p>The platform enforces regulatory requirements at the data entry level. You cannot specify a scan survey method for H-3 measurements — the system won't allow it. You cannot enter measurements for a survey unit before the DCGL is established. You get an automated WRS test with proper tie correction (not the simplified version most Excel templates use) the moment you've entered enough measurements.</p>
<p>But the most distinctive feature is the <strong>4-agent AI consensus system</strong>. Every critical determination — survey unit pass/fail, remediation trigger, FSS report generation — is reviewed by four AI models simultaneously: SecuritySentinel (Grok), AiOracle (GPT-4o), DataWizard (Gemini), and ComplianceChief (Claude). All four must agree before the determination is accepted. If there's disagreement, a Sovereign 144 override review is triggered.</p>
<p>This isn't AI for its own sake. It's a genuine quality assurance mechanism that mirrors the multi-discipline review process that sophisticated nuclear D&D projects already use, but makes it available for projects that can't afford a full review team for every measurement interpretation.</p>

<h2>The Path Forward</h2>
<p>Nuclear decommissioning is accelerating. Research reactors built in the 1960s and 1970s are reaching end-of-life. University labs with decades of radioactive material use are being repurposed. Hospitals are consolidating nuclear medicine programs. The NRC license termination queue is going to grow significantly in the next decade.</p>
<p>Purpose-built MARSSIM software isn't a nice-to-have. For a field where a single documentation error can cost months of delay and tens of thousands of dollars, it's a necessity. Kojie is the first platform to solve this problem completely.</p>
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
<p>At the Collins Federal Services / Kojie model applied at KUMC's Smith-East Lab, the QS function includes:</p>
<ul>
<li><strong>Detailed BOQ</strong>: Line items for every major work component — characterization surveys, decontamination by surface type and classification, equipment removal, waste packaging and manifesting, final status surveys, reporting — with units, quantities, and unit rates</li>
<li><strong>5-Tranche Payment Structure</strong>: Milestone-based payments (T1=15%, T2=25%, T3=30%, T4=20%, T5=10%) tied to objectively verifiable project milestones rather than subjective percent-complete claims</li>
<li><strong>Progress Claim Certification</strong>: AI-assisted review of each progress claim against BOQ completion data, with 4-agent consensus required before certification</li>
<li><strong>Variation Management</strong>: All scope changes formally documented, priced, and approved before work proceeds</li>
</ul>
<p>This structure changes the entire dynamic of the project. Both client and contractor know exactly what was agreed, what has been completed, and what remains. There are no surprises at project completion.</p>

<h2>The AI Advantage in Nuclear QS</h2>
<p>Traditional QS work is labor-intensive and expert-dependent. In a specialized field like nuclear D&D, finding a QS with both quantity surveying credentials and nuclear decommissioning knowledge is extremely difficult. Kojie bridges this gap.</p>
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
  {
    slug: "marssim-survey-unit-classification",
    title: "MARSSIM Survey Unit Classification: How to Get Class 1, 2, and 3 Right",
    category: "Technical Guide",
    readTime: "9 min read",
    excerpt: "The single most consequential decision in any MARSSIM Final Status Survey is survey unit classification. Get it wrong and you'll either miss contamination (and fail NRC review) or waste tens of thousands on over-surveying. Here's the complete classification guide.",
    tags: ["MARSSIM", "Survey Unit Classification", "Class 1", "Class 2", "Class 3", "NUREG-1575", "FSS", "Nuclear Decommissioning"],
    image: "/kojie-tools/blog-survey-unit-classification.png",
    imageAlt: "Nuclear laboratory floor plan with color-coded radiation survey zones showing Class 1, 2, and 3 classification areas",
    toolCta: { label: "Run statistical tests for your survey units:", text: "WRS Test Calculator →", path: "/wrs-calculator" },
    content: `
<h2>Why Classification is the Pivotal Decision</h2>
<p>Every MARSSIM Final Status Survey begins with a foundational question: which areas of the facility are Class 1, which are Class 2, and which are Class 3? The answer determines everything downstream — how many measurements you must take, which statistical test you use, what level of survey intensity is required, and ultimately how much the FSS costs.</p>
<p>Classification errors are the most expensive mistakes in nuclear decommissioning. Classify a genuinely contaminated Class 1 room as Class 2 and you may miss residual contamination that causes NRC rejection and a complete re-survey. Classify every room as Class 1 out of excessive caution and you'll collect thousands of unnecessary measurements at significant cost. The correct classification requires judgment grounded in the facility's radiological use history — which is why MARSSIM requires you to document the basis for every classification decision.</p>

<h2>The Three Survey Unit Classes Defined</h2>
<p><strong>Class 1 areas</strong> are those with the highest potential for residual radioactive contamination. NUREG-1575 defines Class 1 as areas where radioactive materials were used or stored, where contamination above background has been identified, or where the prior use history suggests there is a reasonable likelihood of residual contamination above DCGL levels. Class 1 receives the most intensive survey treatment: the largest sample sizes and the Wilcoxon Rank Sum (WRS) statistical test.</p>
<p><strong>Class 2 areas</strong> are those with a lower potential for contamination. These areas had some radioactive material use or potential for contamination, but prior surveys or use history suggest contamination is unlikely to exceed DCGL levels. Class 2 uses intermediate sample sizes and the Sign test (or WRS test) for statistical clearance.</p>
<p><strong>Class 3 areas</strong> are those where radioactive materials were never used and where contamination above background is not expected — typically administrative areas, exterior spaces, and mechanical rooms remote from laboratory use. Class 3 requires the fewest measurements and uses the Sign test with small sample sizes.</p>

<h2>The Information Required for Classification</h2>
<p>MARSSIM requires you to base classification on documented evidence, not assumptions. The key information sources are:</p>
<ul>
<li><strong>Facility use history</strong>: Which rooms were used for what radioactive material, at what quantities, for how long? Lab notebooks, license amendment records, and building floor plans annotated with use areas are essential sources.</li>
<li><strong>Radiological survey records</strong>: Historical contamination surveys — particularly any contamination incidents, spills, or documented removals — provide direct evidence of which areas had contamination events.</li>
<li><strong>Preliminary characterization survey</strong>: The pre-FSS characterization survey, required before the MARSSIM survey design is finalized, provides current radiological data to inform classification. Areas with detectable contamination above background in the characterization survey must be Class 1 or Class 2.</li>
<li><strong>Physical characteristics</strong>: Porous surfaces (concrete floors, uncoated cinder block walls) in rooms with liquid radioactive material use are higher risk than smooth sealed surfaces. HVAC connections between rooms can spread contamination beyond the point of use.</li>
</ul>

<h2>Common Classification Mistakes</h2>
<p>In practice, the most common misclassification errors are:</p>
<ul>
<li><strong>Classifying corridors adjacent to hot rooms as Class 3</strong>: Corridors adjacent to rooms with heavy radioactive material use — particularly if materials were transported through them — should generally be Class 2, not Class 3. Contamination tracks on flooring and door handles are common.</li>
<li><strong>Treating "low activity" as "no contamination"</strong>: Research labs using microcurie quantities of H-3 or C-14 for years accumulate surface contamination on work surfaces, fume hood sashes, centrifuge rotors, and nearby floors even if no single use was large. Cumulative contamination is the issue.</li>
<li><strong>Ignoring HVAC and drain connections</strong>: Shared HVAC plenum above a contaminated lab can spread surface contamination to neighboring rooms. Floor drains connected to fume hoods may have contamination in the drain pan, p-trap, and surrounding floor.</li>
<li><strong>Classifying rooms by use area only, not by surface type</strong>: A large room with a small hot-use bench in one corner may warrant Class 1 for the bench area and immediate surroundings, Class 2 for the rest of the room, rather than a single classification for the entire room. Sub-unit classification is allowed and often appropriate.</li>
</ul>

<h2>Documenting the Classification Basis</h2>
<p>The FSS report must include the classification basis for every survey unit. The NRC reviewer will assess whether the classifications were appropriate — and if a survey unit was downgraded from Class 1 to Class 2 without adequate justification, they will ask for a supplemental survey of that area. Classification documentation should include:</p>
<ul>
<li>A floor plan showing all survey unit boundaries and class designations</li>
<li>For each Class 1 unit: the specific evidence of contamination or high-likelihood use that drove the Class 1 designation</li>
<li>For each Class 2 unit: the rationale for why Class 1 was not required</li>
<li>For each Class 3 unit: explicit confirmation that radioactive materials were never used and no pathway for contamination exists</li>
<li>Reference to the characterization survey data that informed the classification</li>
</ul>

<h2>What Classification Determines Downstream</h2>
<p>Once classification is set, it drives sample sizes through MARSSIM Table 5.3. For a typical Class 1 survey unit with α = β = 0.05 and a shift parameter of Δ/σ = 3, the minimum sample size is approximately <strong>16 measurements per unit</strong> (plus matched background reference measurements). For Class 2, the Sign test with smaller sample sizes typically requires 6–10 measurements. For Class 3, the Sign test may require as few as 4–6 measurements.</p>
<p>At a labor cost of $150–$300 per measurement (including sample collection, LSC analysis for H-3, and documentation), the difference between Class 1 and Class 3 treatment for a given area is $1,500–$3,000 per survey unit. A facility with 40 survey units where 10 are unnecessarily upgraded to Class 1 is wasting $15,000–$30,000 in survey costs.</p>
<p>The inverse error — under-classifying contaminated areas — is far more expensive. A failed FSS requires remediation, documentation of the re-decontamination, and a complete re-survey of the failed units, typically adding $20,000–$100,000 to project costs and 3–12 months to the timeline.</p>

<h2>The Kojie.works Approach to Classification</h2>
<p>The Kojie platform manages survey unit classification as a first-class data entity. Each survey unit carries its class designation, the documented basis for that designation, the isotopes present, and the applicable DCGL values. The system enforces consistency: you cannot specify a scan-based measurement method for H-3 survey units regardless of class, and you cannot begin data collection for a survey unit without a documented classification basis.</p>
<p>When classification is entered, the platform automatically calculates the minimum required sample sizes for that unit based on the MARSSIM Table 5.3 parameters. The 4-agent AI consensus system reviews classification decisions against the characterization data and use history — flagging cases where a Class 2 designation may be underweighted given the available evidence.</p>
    `.trim(),
  },
  {
    slug: "nuclear-decommissioning-contract-structure",
    title: "Nuclear Decommissioning Contracts: Payment Milestones, Scope, and Avoiding Costly Disputes",
    category: "Contract & Legal",
    readTime: "8 min read",
    excerpt: "The most expensive nuclear decommissioning disputes aren't about radiation — they're about money. Vague scope definitions, ambiguous payment milestones, and missing variation clauses cost facilities and contractors hundreds of thousands of dollars. Here's how to structure a D&D contract properly.",
    tags: ["Nuclear Decommissioning Contract", "D&D Payment Milestones", "Progress Claims", "Nuclear Contract Law", "Decommissioning Scope of Work", "NRC"],
    image: "/kojie-tools/blog-decommissioning-contract.png",
    imageAlt: "Two professionals signing a nuclear decommissioning services contract in a formal boardroom setting",
    content: `
<h2>The Contract Problem Nobody Talks About</h2>
<p>When nuclear decommissioning projects go wrong, the post-mortem usually focuses on the technical failures: unexpected contamination, failed FSS survey units, NRC information requests that stall for months. What gets less attention is the contractual failure that usually precedes and amplifies every technical problem.</p>
<p>A nuclear D&D contract is a legally binding document governing a complex, technically uncertain project being performed by a regulated contractor under NRC (or Agreement State) oversight. It needs to address scope definition, payment structure, regulatory compliance responsibilities, variation management, and dispute resolution in a field where cost and schedule uncertainty is inherent. Most don't.</p>
<p>The typical nuclear decommissioning services agreement is 5–10 pages long, written by a contractor's non-specialist legal counsel, and based on a general construction services template with some radiation safety language added. It is routinely inadequate for the complexity of the work it purports to govern.</p>

<h2>The Essential Elements of a D&D Contract</h2>
<p>A properly structured nuclear decommissioning services contract needs these components:</p>
<ul>
<li><strong>Detailed Scope of Work</strong>: Not "decommission the laboratory" — a room-by-room, system-by-system breakdown of exactly what work the contractor is responsible for, including characterization surveys, decontamination activities, equipment removal, waste packaging and manifesting, final status surveys, and reporting.</li>
<li><strong>Technical Standards Reference</strong>: Explicit identification of the regulatory standards governing the work. For NRC licensees, this means 10 CFR Part 20, NUREG-1575 (MARSSIM), and NUREG-1757. For Agreement State projects, the applicable state regulations. Vague references to "applicable regulations" create disputes about who bears the cost of regulatory changes mid-project.</li>
<li><strong>Licensed Personnel Requirements</strong>: Which roles require licensed or certified individuals? The Radiation Protection Surveyor of record should be identified by name or qualification. The RPS certifies the FSS report — this is a regulatory function with personal liability, and the contract must be clear about who it is.</li>
<li><strong>Milestone-Based Payment Structure</strong>: Progress payments tied to objectively verifiable milestones rather than subjective percent-complete estimates (see below).</li>
<li><strong>Variation Management Clause</strong>: How are scope changes handled? What triggers a variation? Who approves variations and within what timeframe? Disputes about whether additional work was in-scope or a variation are the most common cause of nuclear D&D litigation.</li>
<li><strong>Dispute Resolution Mechanism</strong>: Given the specialized nature of nuclear D&D, standard litigation is a poor dispute resolution mechanism. Binding arbitration with an arbitrator who has nuclear decommissioning expertise is strongly preferable.</li>
</ul>

<h2>Why Milestone Payments Beat Percent-Complete</h2>
<p>The most common payment structure in nuclear D&D contracts is the percent-complete progress claim: the contractor submits a monthly claim asserting that, say, 45% of the scope is complete, and the client pays accordingly. This structure is fundamentally flawed for decommissioning work.</p>
<p>The problem is that "45% complete" is an opinion, not a fact. Two parties can look at the same project and reach very different percent-complete assessments — and without an independent quantity surveyor on the project, there is no objective arbiter. Disputes about progress claims are endemic to percent-complete contract structures.</p>
<p>A milestone-based payment structure ties each payment to a specific, verifiable project event. For a research laboratory decommissioning project, a well-structured milestone payment schedule might look like:</p>
<ul>
<li><strong>Tranche 1 (15%)</strong>: Mobilization, characterization survey complete, MARSSIM survey design document approved by RPS</li>
<li><strong>Tranche 2 (25%)</strong>: Decontamination of all Class 1 areas complete, waste manifested and removed from site</li>
<li><strong>Tranche 3 (30%)</strong>: Final Status Survey data collection complete for all survey units</li>
<li><strong>Tranche 4 (20%)</strong>: FSS report submitted to NRC/Agreement State</li>
<li><strong>Tranche 5 (10%)</strong>: License termination letter received</li>
</ul>
<p>Each milestone is binary — either the characterization survey is complete and the design document is approved, or it isn't. There is no argument about whether it's 47% or 52% complete. This structure protects both parties: the client only pays for work that is demonstrably done, and the contractor has clear milestones to work toward with predictable cash flow.</p>

<h2>The Variation Trap</h2>
<p>Variations (scope changes) are inevitable in nuclear decommissioning. The characterization survey almost always reveals contamination in unexpected areas. NRC information requests may require additional survey work. Building conditions discovered during decontamination may require more extensive surface removal than anticipated.</p>
<p>The danger zone is when variations are performed without agreement. A contractor who encounters unexpected contamination and immediately begins remediation — without stopping to document the scope change and get written approval — has no contractual basis for additional payment. A client who verbally approves additional work but refuses to sign a formal variation order creates the same problem from the other direction.</p>
<p>The contract must specify: the definition of a variation (any work not explicitly in the Scope of Work), the process for identifying and pricing variations before work commences, the approval threshold (who can approve variations under X dollars), and the consequence of performing unauthorized variation work (typically: no payment without prior written approval).</p>
<p>Well-managed nuclear D&D projects treat every variation as a formal transaction. This may feel bureaucratic on a first encounter, but it is the only way to prevent the "scope creep and blame" dynamic that defines poorly managed decommissioning projects.</p>

<h2>Jurisdiction and Regulatory Responsibility</h2>
<p>For projects in Agreement States (like Kansas under KDHE K.A.R. 28-35), the contract must clearly allocate regulatory responsibility. The NRC/Agreement State communicates with the licensee, not the contractor. But the contractor is performing the regulated work. The contract must specify:</p>
<ul>
<li>Who prepares and submits the license termination request (typically the contractor prepares, the licensee submits)</li>
<li>Who is responsible for responding to NRC information requests</li>
<li>Who certifies the FSS report (the licensed RPS of record)</li>
<li>What happens if NRC requires additional surveys: is this a contractor obligation or a variation?</li>
<li>Who bears the cost of regulatory delays outside either party's control</li>
</ul>

<h2>How Kojie.works Supports Contract Management</h2>
<p>The Kojie platform generates NRC and KDHE-compliant progress claim documents tied directly to MARSSIM survey unit completion data. Because survey units in the platform carry their class designation, measurement data, and statistical test results, a progress claim can reference exactly which survey units have passed FSS, how many remain, and what percentage of the total survey scope is complete — with objective, audit-trailed data behind every number.</p>
<p>This transforms progress claims from negotiating positions into verifiable facts. The claim says 67% of Class 1 survey units have passed WRS clearance, and the platform has the complete measurement data to back it up. Disputes become much harder to sustain when the underlying data is transparent and reproducible.</p>
    `.trim(),
  },
  {
    slug: "alara-nuclear-decommissioning",
    title: "ALARA in Nuclear Decommissioning: What the NRC Actually Requires You to Document",
    category: "Regulatory Guidance",
    readTime: "7 min read",
    excerpt: "ALARA — As Low As Reasonably Achievable — is a legal requirement for NRC license termination, not just a philosophy. But what does the NRC actually look for in your ALARA demonstration? Most FSS reports get this wrong. Here's exactly what is required.",
    tags: ["ALARA", "NRC License Termination", "10 CFR 20.1402", "10 CFR 20.1403", "ALARA Decommissioning", "FSS Report", "Nuclear Decommissioning"],
    image: "/kojie-tools/blog-alara-documentation.png",
    imageAlt: "Health physicist reviewing ALARA radiation dose records and monitoring dosimetry data in a nuclear facility control room",
    toolCta: { label: "Manage your FSS documentation digitally:", text: "Try Kojie →", path: "/" },
    content: `
<h2>ALARA Is Not Optional in Decommissioning</h2>
<p>Ask most health physicists what ALARA means and they'll tell you it's the principle that radiation doses should be kept as low as reasonably achievable, economic and social factors being taken into account. That's correct but incomplete for decommissioning purposes. Under 10 CFR 20.1402, NRC license termination requires not just that residual contamination meets the 25 mrem/year dose criterion — it also requires an explicit demonstration that <strong>the residual contamination has been reduced to ALARA levels</strong>.</p>
<p>This is a distinct, additional requirement. A facility could theoretically have all survey units pass WRS statistical tests against DCGL_W and still fail the ALARA requirement if it could be shown that further decontamination was reasonably achievable. The NRC takes this seriously. FSS reports that treat ALARA as a checkbox — a single paragraph asserting "ALARA principles were followed throughout the project" — regularly receive information requests asking for a more substantive analysis.</p>

<h2>What the NRC Guidance Actually Says</h2>
<p>NUREG-1757, Volume 2, Section 2.11 addresses the ALARA requirement for license termination. The key regulatory basis is:</p>
<ul>
<li><strong>10 CFR 20.1402</strong>: The unrestricted release standard — residual radioactivity that results in a TEDE of 25 mrem/year or less AND is ALARA.</li>
<li><strong>10 CFR 20.1403</strong>: The restricted release standard — allows higher residual activity with institutional controls, but still requires ALARA.</li>
<li><strong>Regulatory Guide 4.21</strong>: "Minimization of Contamination and Radioactive Waste Generation: Life-Cycle Planning" — provides NRC guidance on ALARA planning, including for decommissioning.</li>
</ul>
<p>The NUREG guidance makes clear that ALARA in decommissioning means analyzing whether additional decontamination effort — beyond what was done — would provide a radiation protection benefit that justifies the cost and worker dose. This is a cost-benefit analysis, not a vague principle.</p>

<h2>The Three-Part ALARA Demonstration</h2>
<p>A defensible ALARA demonstration in an FSS report has three components:</p>

<h3>1. Document What Was Done</h3>
<p>Describe the decontamination methods used for each survey unit and why they were selected. For Class 1 areas with high contamination: chemical decontamination methods, abrasive techniques, and surface removal should be documented. For Class 2 areas: wet wiping and smear decontamination. The documentation should show progressive decontamination — before/after measurements demonstrating that each decontamination cycle reduced contamination levels.</p>
<p>If decontamination was stopped before measurements reached background, document why. Was the material non-transferable contamination fixed in a matrix? Did further decontamination risk generating significantly larger waste volumes with minimal dose reduction? These are legitimate ALARA bases.</p>

<h3>2. Analyze Residual Dose</h3>
<p>For any survey unit where residual contamination remains above background (even if below DCGL_W), estimate the dose to the hypothetical critical group from that residual contamination. RESRAD-ONSITE is the standard code for this analysis, but simplified dose estimates using the DCGL dose factors from NUREG-1757 are acceptable for most research laboratory projects.</p>
<p>The goal is to demonstrate that the remaining dose is small. If all survey units pass WRS at measurement levels well below DCGL_W — say, at 15–20% of DCGL_W — the corresponding dose is 3–5 mrem/year, well within the 25 mrem/year limit and clearly ALARA. The numbers need to be in the report.</p>

<h3>3. Justify the Stopping Point</h3>
<p>This is the component most FSS reports omit. The ALARA analysis must explain why decontamination was not continued to background levels. The typical justification framework:</p>
<ul>
<li><strong>Cost-benefit analysis</strong>: Estimate the cost of additional decontamination that would reduce dose by X mrem/year. Using the NRC's implicit value of $2,000 per person-rem (from Regulatory Guide 8.8), calculate whether the additional cost is justified by the dose reduction. If further decontamination costs $10,000 and would reduce annual dose by 2 mrem/year (0.002 person-rem per year for one critical group member), the cost per person-rem is $5,000/person-rem — barely above the NRC threshold and arguably not ALARA-justified.</li>
<li><strong>Worker dose consideration</strong>: Additional decontamination delivers additional dose to the workers performing the work. If reducing residual dose by 1 mrem/year to future occupants requires delivering 500 mrem to the worker performing the decontamination, the net dose impact is clearly negative.</li>
<li><strong>Waste volume and classification</strong>: More aggressive decontamination generates more radioactive waste. If surface removal would generate Class A LLW requiring disposal at significant cost, while surface wiping reduces contamination to 10% of DCGL_W, the ALARA balance may favor stopping at the wiped surface level.</li>
</ul>

<h2>Common ALARA Documentation Failures</h2>
<p>The NRC most commonly issues information requests on ALARA for these reasons:</p>
<ul>
<li><strong>"ALARA was maintained throughout decommissioning" with no analysis</strong>: This is the most common failure. Asserting ALARA without demonstrating it is not sufficient.</li>
<li><strong>No dose estimate for residual contamination</strong>: The ALARA analysis must quantify the residual dose, not just confirm it's below DCGL.</li>
<li><strong>Missing justification for stopping decontamination</strong>: Why was decontamination stopped when measurements were still above background? If there's no documented reason, the NRC will ask.</li>
<li><strong>No worker dose records</strong>: If significant worker dose was incurred during decontamination, it should be documented. High worker dose is relevant to the ALARA cost-benefit analysis.</li>
</ul>

<h2>ALARA in the Kojie.works Platform</h2>
<p>Kojie's MARSSIM management module tracks measurement trends across decontamination cycles — storing before/after data for each decontamination event with timestamps and method documentation. When FSS reports are generated, the platform assembles the ALARA narrative from this data, showing the progressive contamination reduction and the measurement levels at which each survey unit was cleared.</p>
<p>The 4-agent AI consensus system performs a ALARA assessment as part of each survey unit pass/fail determination, flagging cases where residual measurements are close to DCGL_W and where additional decontamination effort should be documented or justified. This turns ALARA from an afterthought into an integrated part of the survey workflow.</p>
    `.trim(),
  },
  {
    slug: "nuclear-decommissioning-project-delays",
    title: "Why Nuclear Decommissioning Projects Are Always Late: 7 Root Causes (And How to Prevent Them)",
    category: "Project Management",
    readTime: "8 min read",
    excerpt: "The average nuclear decommissioning project runs 6–18 months over its original schedule. This isn't bad luck — it's a predictable set of failures that occur on almost every project. Here are the 7 root causes and the practical fixes.",
    tags: ["Nuclear Decommissioning Project Management", "D&D Schedule", "Decommissioning Timeline", "Nuclear Project Delays", "NRC License Termination", "MARSSIM Schedule"],
    image: "/kojie-tools/blog-project-management.png",
    imageAlt: "Nuclear decommissioning project management command center with detailed Gantt chart milestone schedule",
    content: `
<h2>The Schedule Problem Is Systemic</h2>
<p>The nuclear decommissioning industry has a schedule problem that is widely acknowledged and poorly understood. Ask any facility that has completed a research laboratory decommissioning how long it took versus the original estimate, and the answer is almost always the same: it took longer. Often significantly longer.</p>
<p>This isn't primarily a function of unexpected technical discoveries — though those contribute. It's a function of structural problems that exist on virtually every project. The same mistakes get made on every job because nobody has built the institutional knowledge to prevent them. The knowledge lives with individual project managers and RPS professionals who move between employers, and rarely gets codified into systematic project controls.</p>
<p>Here are the seven root causes of nuclear D&D schedule overruns, in order of how frequently they occur.</p>

<h2>Cause 1: Survey Design Done Too Late</h2>
<p>MARSSIM explicitly requires the Final Status Survey design — including survey unit classifications, sample sizes, DCGL values, and measurement methods — to be finalized <em>before</em> data collection begins. In practice, many projects begin collecting measurements before the survey design is formally documented, then retrofit the design to match the data collected.</p>
<p>This creates an expensive problem. When the NRC reviews the FSS report, they look for internal consistency between the design document and the collected data. Measurements taken before the design was finalized, at locations that don't match the design, or using methods not specified in the design create information request triggers that add months to NRC review time. The fix is simple: complete and have the survey design formally reviewed (ideally by the RPS of record) before a single FSS measurement is taken.</p>

<h2>Cause 2: Underestimating Characterization Time</h2>
<p>The radiological characterization survey — the pre-FSS baseline that establishes where contamination is — is almost universally underestimated. Facilities plan two weeks for characterization and it takes six. Why? Because characterization almost always finds more contamination in more locations than expected.</p>
<p>Unexpected contamination in characterization means reclassification of survey units upward (more Class 1 areas than planned), additional decontamination scope, and a revised survey design. All of this takes time. Building in realistic contingency — at least 50% more time than the initial characterization estimate — is a project management discipline that the nuclear D&D industry consistently fails to apply.</p>

<h2>Cause 3: H-3 Measurement Turnaround Time</h2>
<p>Tritium (H-3) measurements require LSC analysis of smear samples. Unlike direct scan measurements, which give results in the field in real time, LSC analysis is a laboratory process. Samples must be collected in the field, transported to an analytical laboratory, prepared (adding scintillation cocktail, dark-adapting), and counted in the LSC analyzer — a process that typically takes 2–5 business days from sample collection to result.</p>
<p>For projects with significant H-3 survey scope, this turnaround time creates a critical path bottleneck. If you have 200 H-3 smear samples to collect and analyze, and your laboratory processes 50 per week, you have at minimum a 4-week analytical bottleneck built into your schedule — before accounting for any resampling required for failed measurements. Projects that don't model this bottleneck explicitly in their schedule routinely underestimate FSS duration by 4–8 weeks.</p>

<h2>Cause 4: Failed Survey Units Requiring Re-Survey</h2>
<p>No project plan accounts for failed survey units. But on real projects — particularly Class 1 areas with significant historic use — 10–25% of survey units fail WRS on the first attempt. Each failure means: additional decontamination (2–5 days), re-sampling (1–2 days), laboratory analysis (3–5 days for H-3), WRS recalculation, and report update. That's 2–3 weeks per failed unit, and if multiple units fail simultaneously, the delays stack.</p>
<p>The fix is not to assume no failures (they will happen) but to sequence survey work so that high-risk units are done first, leaving time in the schedule to address re-surveys before the FSS report is needed. Running all survey units simultaneously and finding 15 failures at the end of data collection is a scheduling catastrophe that is entirely avoidable.</p>

<h2>Cause 5: FSS Report Writing Underestimated</h2>
<p>The Final Status Survey report is a substantial document. A comprehensive FSS report for a medium-sized research facility — 20–40 survey units, multiple isotopes — will run 100–300 pages plus appendices. Writing it requires compiling all measurement data, calculating WRS tests for every survey unit (with complete documentation of all ranks and statistics), writing the ALARA analysis, and assembling decontamination records, waste disposal manifests, instrument calibration records, and regulatory correspondence.</p>
<p>Most project schedules allocate two to three weeks for FSS report writing. In practice, it almost always takes four to eight weeks. Every piece of data from the field needs to be verified, formatted, and cross-referenced. WRS calculations need an independent check. The ALARA analysis needs to be written from scratch. The document needs legal review for anything going to KDHE or the NRC. Two weeks is not a serious allocation for this task.</p>

<h2>Cause 6: NRC Information Request Response Time</h2>
<p>When the NRC reviews an FSS report and has questions — which they almost always do — they issue an Information Request (IR). The licensee has 30 days to respond (extensions can be requested). But generating a thorough IR response is not a 30-day task if the original FSS documentation is incomplete or poorly organized.</p>
<p>IR responses require going back to raw data, potentially collecting additional measurements, redoing WRS calculations, and producing supplemental documentation. If the original project records are disorganized — data in multiple spreadsheets, scanned paper records, inconsistent file naming — finding the information to answer an NRC question can take weeks in itself. Projects that maintain audit-ready, organized records throughout (not just at the end) dramatically reduce IR response time.</p>

<h2>Cause 7: Contractor Availability Gaps</h2>
<p>Nuclear D&D contractors are small businesses with small teams. The RPS who designed your survey may be on another project when your survey data collection begins. The laboratory technician who processes your LSC samples goes on leave. The project manager who knows your project history leaves the firm mid-project. Knowledge gaps in small contractor teams create delays that have nothing to do with the technical work — but they happen constantly.</p>
<p>The mitigation is redundancy in documentation: keeping complete, organized records in a system that any qualified team member can pick up, rather than in individual employees' heads. A digital project management platform that maintains the full project history — all measurement data, survey designs, correspondence, and decision records — makes knowledge transfer possible when team changes occur.</p>

<h2>Building a Realistic Schedule</h2>
<p>A realistic schedule for a research laboratory decommissioning starts from these baselines, then applies project-specific adjustments:</p>
<ul>
<li>Characterization survey: minimum 4 weeks (double your first estimate)</li>
<li>Survey design finalization: 2 weeks after characterization complete</li>
<li>Decontamination (before FSS): 4–12 weeks depending on contamination extent</li>
<li>FSS data collection: 4–8 weeks (accounting for H-3 LSC turnaround)</li>
<li>Re-survey of failed units: budget 2 weeks contingency per 10 survey units</li>
<li>FSS report writing: 6–8 weeks minimum</li>
<li>NRC/Agreement State review: 6–18 months (Agreement States are often faster)</li>
</ul>
<p>From characterization start to license termination letter, 18–30 months is a realistic baseline for a moderate-complexity research lab. Projects that plan for 12 months will be disappointed.</p>
    `.trim(),
  },
  {
    slug: "minimum-detectable-concentration-nuclear",
    title: "Minimum Detectable Concentration (MDC) in Nuclear Decommissioning: Calculation Guide",
    category: "Technical Guide",
    readTime: "10 min read",
    excerpt: "MDC is the survey instrument's lower detection limit — and it must be below DCGL_W for your FSS data to be valid. Regulatory reviewers catch MDC errors frequently. Here's the complete calculation method and why it matters.",
    tags: ["Minimum Detectable Concentration", "MDC Nuclear", "MARSSIM MDC", "Radiation Survey Detection Limit", "NUREG-1575", "FSS Instrumentation", "Nuclear Decommissioning"],
    image: "/kojie-tools/blog-license-termination.png",
    imageAlt: "Nuclear laboratory radiation measurement instruments and detection equipment for FSS surveys",
    toolCta: { label: "Check DCGL values for your isotopes:", text: "Open DCGL Calculator →", path: "/dcgl-calculator" },
    content: `
<h2>What MDC Is — and Why It Controls Your Survey Validity</h2>
<p>The <strong>Minimum Detectable Concentration (MDC)</strong> is the lowest surface activity concentration that a measurement system can reliably distinguish from background at a specified level of statistical confidence. In the MARSSIM context, MDC is calculated for each instrument-method-isotope combination used in the Final Status Survey, and the result determines whether that combination is even capable of detecting contamination at the regulatory release level.</p>
<p>MARSSIM requires that the MDC of each survey instrument and method be <strong>less than or equal to DCGL_W</strong> for the applicable isotope. If your MDC exceeds DCGL_W, your instrument cannot reliably detect contamination at the regulatory limit — which means your survey data is incapable of demonstrating compliance. Any FSS submission using a measurement system with MDC > DCGL_W will be rejected by the NRC.</p>
<p>This is not an obscure technicality. MDC failures are among the most common causes of NRC information requests on FSS reports. They're also among the most embarrassing — because they mean the entire survey data set may need to be discarded and re-collected with appropriately sensitive equipment.</p>

<h2>The MARSSIM MDC Formula</h2>
<p>NUREG-1575 (MARSSIM) defines the MDC for surface activity measurements using the Currie formula for the minimum detectable signal at a specified false positive rate (α = 0.05) and false negative rate (β = 0.05):</p>
<blockquote>
MDC = (2.33√(2·B/T_b) + 1.645/T_s) / (ε × A)
</blockquote>
<p>Where:</p>
<ul>
<li><strong>B</strong> = background counts (measured during background counting period T_b)</li>
<li><strong>T_b</strong> = background counting time (seconds)</li>
<li><strong>T_s</strong> = sample or survey counting time (seconds)</li>
<li><strong>ε</strong> = instrument detection efficiency for the isotope (counts per disintegration)</li>
<li><strong>A</strong> = effective survey area (cm²) — the area over which the probe integrates signal</li>
</ul>
<p>The result is in units of dpm/100cm² (when area is normalized to 100cm²), the same units as DCGL_W. MDC must be ≤ DCGL_W for the measurement system to be valid for FSS use.</p>

<h2>MDC for Different Isotopes and Methods</h2>
<p>The MDC calculation is highly specific to the isotope and measurement method combination. The most critical cases for research laboratory decommissioning:</p>

<h3>Carbon-14 (C-14) — Direct Scan</h3>
<p>C-14 can be detected by direct scan using a GM pancake detector or proportional counter. Typical parameters:</p>
<ul>
<li>Background count rate: 50–200 cpm (highly variable by detector and building background)</li>
<li>Scan speed: must be slow enough for the survey time T_s to be meaningful — typically 0.1–0.2 m/s for a pancake probe</li>
<li>Detector efficiency for C-14 (14C beta at surface): 3–8% for GM pancake; 10–20% for large-area proportional counter</li>
<li>Probe area: typically 15–20 cm² for a GM pancake (HP-210 or equivalent)</li>
</ul>
<p>For a typical GM pancake with 5% efficiency, 15cm² probe area, 120 cpm background, and 2-second scan time per position, the MDC calculates to approximately 3,000–5,000 dpm/100cm². This is at or near the DCGL_W of 5,000 dpm/100cm² for C-14 — meaning the margin is very thin.</p>
<p>This is why large-area proportional counters (150cm² probe area, 15–20% efficiency) are preferred for C-14 scanning: their MDC is typically 800–1,500 dpm/100cm², well below DCGL_W.</p>

<h3>Tritium (H-3) — LSC Only</h3>
<p>H-3 has a maximum beta energy of 18.6 keV — too low to penetrate any detector window. <strong>H-3 cannot be measured by direct scan.</strong> All H-3 measurements must use Liquid Scintillation Counting (LSC) of smear samples.</p>
<p>For LSC MDC calculation:</p>
<ul>
<li>LSC counting efficiency for H-3: typically 40–60% in optimized cocktail</li>
<li>Background count rate: 15–30 cpm (depends on cocktail, vial, and instrument calibration)</li>
<li>Counting time: typically 10 minutes per sample (T_s = 600 seconds)</li>
<li>Smear transfer efficiency: typically 10% (smear picks up 10% of transferable surface contamination)</li>
<li>Smear area: typically 100 cm²</li>
</ul>
<p>Combining LSC counting efficiency (50%) with smear transfer efficiency (10%) gives an overall collection-and-counting efficiency of about 5%. With this efficiency and typical background, the MDC for a 10-minute LSC count calculates to approximately 800–1,200 dpm/100cm² — well below the H-3 DCGL_W of 15,000 dpm/100cm². LSC is more than adequate for H-3 FSS surveys.</p>

<h2>The Scan MDC vs. Static MDC Distinction</h2>
<p>MARSSIM distinguishes between two types of MDC in survey operations:</p>
<p><strong>Static MDC</strong> applies to fixed-position measurements where the detector stays stationary for a defined counting period T_s. The counting time is typically 1–2 minutes, giving good statistical precision. Static MDC is used for smear samples (all H-3) and fixed-point direct measurements.</p>
<p><strong>Scan MDC</strong> applies to moving surveys where the detector is passed across surfaces. The effective counting time per unit area depends on scan speed — slower scans give lower MDC but take proportionally longer. The scan MDC formula incorporates the scan speed (v in cm/s) and the probe width (w in cm) to calculate the effective sample time:</p>
<blockquote>T_s (effective) = w / v × (probe integration time)
</blockquote>
<p>Scan surveys are used primarily for Class 1 area scanning to identify elevated areas before systematic grid measurement. They should not be the only measurement method for FSS data collection — the scan MDC is typically higher than the static MDC, and scan survey data alone may not satisfy the MARSSIM statistical requirements.</p>

<h2>MDC Documentation in the FSS Report</h2>
<p>The FSS report must document MDC for every instrument-isotope-method combination used in the survey. Required documentation includes:</p>
<ul>
<li>Instrument make, model, and serial number</li>
<li>Detector type and probe area</li>
<li>Calibration data including detection efficiency for the specific isotope</li>
<li>Background count rate (measured on-site in the survey area)</li>
<li>Counting time used (T_s and T_b)</li>
<li>Calculated MDC value with units</li>
<li>Comparison to DCGL_W confirming MDC ≤ DCGL_W</li>
</ul>
<p>The efficiency value used for MDC must match the calibration source geometry. An efficiency measured with a point source is not valid for a surface contamination MDC — the source must be a surface distribution (typically a large-area reference source or NIST-traceable surface contamination standard).</p>

<h2>What Happens When MDC Exceeds DCGL</h2>
<p>If MDC > DCGL_W, the measurement system cannot reliably detect contamination at the clearance level. Options:</p>
<ul>
<li><strong>Increase counting time</strong>: Longer counts reduce MDC. If the problem is marginal, doubling T_s may bring MDC below DCGL_W.</li>
<li><strong>Change instrument</strong>: A more efficient detector (larger probe area, higher efficiency) will have lower MDC. For C-14, switch from a GM pancake to a large-area proportional counter.</li>
<li><strong>Accept higher detection limit for Class 3 areas only</strong>: For Class 3 areas where contamination is not expected and a scan survey is only looking for gross contamination, a somewhat higher scan MDC may be justifiable if supported by the survey design. This is not acceptable for Class 1 areas.</li>
<li><strong>Collect more static measurements</strong>: Replace scan survey data with fixed-point static measurements at specified grid locations. More data points with longer counting times per point will satisfy MARSSIM requirements even if the scan MDC is marginal.</li>
</ul>

<h2>MDC Verification in Kojie.works</h2>
<p>The Kojie platform requires MDC documentation at the survey unit level before data entry is permitted. Each survey unit configuration specifies the measurement method, instrument, and isotope — and the platform validates that the calculated MDC for that combination is within the acceptable range for the specified DCGL. If MDC > DCGL_W, the system flags the configuration and blocks FSS data entry until a valid measurement method is specified or the MDC calculation is corrected.</p>
<p>This prevents the scenario — common in Excel-based systems — where an invalid measurement method is used throughout data collection, and the MDC exceedance is only discovered during FSS report review.</p>
    `.trim(),
  },
];
