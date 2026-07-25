from docx import Document
from docx.shared import Pt, Inches, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml.ns import qn
from docx.oxml import OxmlElement
import copy

doc = Document()

# ── Page setup ────────────────────────────────────────────────────────────────
for section in doc.sections:
    section.top_margin    = Inches(1.0)
    section.bottom_margin = Inches(1.0)
    section.left_margin   = Inches(1.25)
    section.right_margin  = Inches(1.25)
    section.page_width    = Inches(8.5)
    section.page_height   = Inches(11)

# ── Base style ────────────────────────────────────────────────────────────────
normal = doc.styles['Normal']
normal.font.name  = 'Times New Roman'
normal.font.size  = Pt(12)
normal.paragraph_format.space_after  = Pt(6)
normal.paragraph_format.space_before = Pt(0)

# ── Helpers ───────────────────────────────────────────────────────────────────
def heading(text, level=1):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    run = p.add_run(text)
    run.bold = True
    run.font.size = Pt(12)
    run.font.name = 'Times New Roman'
    p.paragraph_format.space_before = Pt(10)
    p.paragraph_format.space_after  = Pt(4)
    return p

def body(text, indent=False, bold_prefix=None):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    if indent:
        p.paragraph_format.left_indent = Inches(0.35)
    if bold_prefix:
        r = p.add_run(bold_prefix)
        r.bold = True
        r.font.name = 'Times New Roman'
        r.font.size = Pt(12)
    r2 = p.add_run(text)
    r2.font.name = 'Times New Roman'
    r2.font.size = Pt(12)
    p.paragraph_format.space_after = Pt(6)
    return p

def bullet(text, indent_level=1):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    indent = Inches(0.35 * indent_level)
    p.paragraph_format.left_indent   = indent
    p.paragraph_format.first_line_indent = Inches(-0.2)
    r = p.add_run(f"\u2022  {text}")
    r.font.name = 'Times New Roman'
    r.font.size = Pt(12)
    p.paragraph_format.space_after = Pt(4)
    return p

def spacer():
    p = doc.add_paragraph()
    p.paragraph_format.space_after  = Pt(2)
    p.paragraph_format.space_before = Pt(2)

def hline():
    p = doc.add_paragraph()
    pPr = p._p.get_or_add_pPr()
    pBdr = OxmlElement('w:pBdr')
    bottom = OxmlElement('w:bottom')
    bottom.set(qn('w:val'), 'single')
    bottom.set(qn('w:sz'), '6')
    bottom.set(qn('w:space'), '1')
    bottom.set(qn('w:color'), '999999')
    pBdr.append(bottom)
    pPr.append(pBdr)
    p.paragraph_format.space_after = Pt(8)

# ══════════════════════════════════════════════════════════════════════════════
#  TITLE
# ══════════════════════════════════════════════════════════════════════════════
title_p = doc.add_paragraph()
title_p.alignment = WD_ALIGN_PARAGRAPH.CENTER
t = title_p.add_run('NON-DISCLOSURE AGREEMENT')
t.bold = True
t.font.size = Pt(14)
t.font.name = 'Times New Roman'
title_p.paragraph_format.space_before = Pt(0)
title_p.paragraph_format.space_after  = Pt(16)

# ══════════════════════════════════════════════════════════════════════════════
#  PREAMBLE
# ══════════════════════════════════════════════════════════════════════════════
body(
    'THIS NON-DISCLOSURE AGREEMENT (the \u201cAgreement\u201d) is made effective as of the date of '
    'last signature (the \u201cEffective Date\u201d) by and between (i) GUARDIAN POSSE, LLC '
    '(\u201cGuardian Posse\u201d), an Arkansas domestic limited liability company, with its '
    'principal place of business at 215 S. Arkansas Ave, and (ii) BROWN FEDERAL SERVICES '
    '(\u201cBFS\u201d), with its principal place of business at [Address] (each, a \u201cParty,\u201d '
    'and together, the \u201cParties\u201d). This Agreement is entered into for the purpose of '
    'preventing the unauthorized disclosure of certain Proprietary and/or Confidential Information.'
)

# ══════════════════════════════════════════════════════════════════════════════
#  RECITALS
# ══════════════════════════════════════════════════════════════════════════════
heading('RECITALS')
body('Guardian Posse and BFS own certain technologies and other Proprietary and/or Confidential Information.')
body('During the term of this Agreement, each Party may disclose to, and/or receive from, the other Party certain information for the \u201cPurpose\u201d (as defined below).')
body('The Parties desire to evaluate and determine their respective interests by exchanging such information under the terms and conditions of this Agreement.')
body('NOW, THEREFORE, in consideration of the promises and mutual covenants set forth in this Agreement, the Parties agree as follows:')

# ══════════════════════════════════════════════════════════════════════════════
#  PURPOSE
# ══════════════════════════════════════════════════════════════════════════════
heading('PURPOSE')
body(
    'The Parties wish to exchange certain Proprietary and/or Confidential Information (defined below) '
    'to explore potential synergies for teaming and business development opportunities for the '
    'Department of Energy and other federal agencies, including bringing mutual products and '
    'differentiators to market (the \u201cPurpose\u201d). In furtherance of the Purpose, it may be '
    'necessary or desirable for one Party (the \u201cDisclosing Party\u201d) to disclose to the other '
    'Party (the \u201cReceiving Party\u201d) Proprietary and/or Confidential Information.'
)

# ══════════════════════════════════════════════════════════════════════════════
#  DEFINITIONS
# ══════════════════════════════════════════════════════════════════════════════
heading('DEFINITIONS')

body('', bold_prefix='\u201cProprietary and/or Confidential Information\u201d (hereinafter \u201cPCI\u201d) ')
# overwrite last para
p = doc.paragraphs[-1]
p.runs[-1].text = (
    'means information or knowledge related to a Party\u2019s business and technologies, including '
    '(without limitation) technical or financial information, data, reports, interpretations, '
    'forecasts and records; business practices and strategies; engineering designs and drawings; '
    'tools and systems; product specifications; test results; prototypes; computer software; '
    'know-how; trade secrets; cost and pricing information; company/competition-sensitive data; '
    'and information related to a Party\u2019s Intellectual Property (defined below), whether '
    'written, oral, or otherwise, furnished by the Disclosing Party to the Receiving Party.'
)

body('', bold_prefix='Exclusions: ')
p = doc.paragraphs[-1]
p.runs[-1].text = (
    'Except as required by applicable federal, state, or local law or regulation, PCI does not '
    'include information that:'
)
bullet('was in the public domain at the time of, or prior to, disclosure;')
bullet('enters the public domain other than by breach of this Agreement;')
bullet('is or becomes public knowledge other than as a result of a breach of this Agreement;')
bullet('was known by the Receiving Party prior to disclosure, as evidenced by written records;')
bullet('was disclosed to the Receiving Party in good faith by a third party not in violation of any obligations of confidentiality to the Disclosing Party; or')
bullet('was independently and lawfully developed by the Receiving Party prior to receiving PCI, as evidenced by presently existing written documentation.')

body('', bold_prefix='Oral or Visual Disclosure: ')
p = doc.paragraphs[-1]
p.runs[-1].text = (
    'PCI disclosed orally or by demonstration in connection with the Purpose of this Agreement will '
    'be deemed proprietary only if it is identified as such at the time of disclosure and then '
    'summarized, confirmed, and delivered to the Receiving Party in a written, labeled description '
    'within two (2) weeks. The Parties shall provide the same protection to all forms of electronic '
    'transmission of PCI (including electronic mail, facsimile, and file transfer protocol) as they '
    'provide to other forms of information transmission under this Agreement. Notwithstanding the '
    'foregoing, each Party will make reasonable efforts to mark PCI as confidential and proprietary; '
    'however, failure to mark information will not, by itself, render the information '
    'non-confidential or non-proprietary.'
)

body('', bold_prefix='\u201cIntellectual Property\u201d ')
p = doc.paragraphs[-1]
p.runs[-1].text = (
    'means the Technology (hereinafter defined) contributed by a Party as well as the registered '
    'and unregistered marks, trademarks, trade dress and design rights associated with such '
    'Party\u2019s business and their Technology.'
)

body('', bold_prefix='\u201cIntellectual Property Rights\u201d ')
p = doc.paragraphs[-1]
p.runs[-1].text = 'under this Agreement means the rights associated with or arising out of any of the following:'
bullet('patent applications, continuations-in-part, revisions, renewals, extensions, and reexaminations thereof, and any identified invention disclosures;')
bullet('trade secret rights and corresponding rights in confidential information and other nonpublic information (whether or not patentable), including such rights in ideas, formulas, compositions, inventor\u2019s notes, discoveries and improvements, know-how, manufacturing and production processes and techniques, testing information, research and development information, inventions, invention disclosures, unpatented blueprints, drawings, specifications, designs, plans, proposals and technical data, business and marketing plans, market surveys, market know-how and customer lists and information;')
bullet('all copyrights, copyrightable works, rights in databases, data collections, \u201cmoral\u201d rights, mask works, industrial designs, industrial design registrations and applications therefor, copyright registrations and applications therefor and corresponding rights in works of authorship;')
bullet('all trademarks, service marks, logos, trade dress and trade names indicating the source of goods or services, and other indicia of commercial source or origin (whether registered, common law, statutory or otherwise), all registrations and applications to register the foregoing anywhere in the world and all goodwill associated therewith;')
bullet('all internet electronic addresses, uniform resource locators and alphanumeric designations associated therewith, social media identifiers, social media accounts, and all registrations for any of the foregoing; and')
bullet('any similar, corresponding or equivalent rights to any of the foregoing anywhere in the world.')

body('', bold_prefix='\u201cTechnology\u201d ')
p = doc.paragraphs[-1]
p.runs[-1].text = (
    'under this Agreement means any patent, copyright, methods, techniques, discoveries, inventions '
    '(whether patentable or not), formulae, formulations, technical and product specifications, '
    'equipment, descriptions, plans, layouts, drawings, computer programs, assembly, quality '
    'control, installation and operating procedures, operating manuals, technical and marketing '
    'information, designs, data, know-how and any application of the foregoing and other information '
    'supplied by one of the Parties.'
)

body('', bold_prefix='\u201cRepresentatives\u201d ')
p = doc.paragraphs[-1]
p.runs[-1].text = (
    'means as to any Party its directors, officers, employees, agents, advisors (including without '
    'limitation, financial advisors, financing sources, consultants, legal counsel, and accountants), '
    'controlling persons, and lenders.'
)

# ══════════════════════════════════════════════════════════════════════════════
#  RIGHTS AND RESPONSIBILITIES
# ══════════════════════════════════════════════════════════════════════════════
heading('RIGHTS AND RESPONSIBILITIES')

body('', bold_prefix='Rights of Ownership: ')
p = doc.paragraphs[-1]
p.runs[-1].text = (
    'Other than the rights expressly granted herein, neither this Agreement, nor the disclosure of '
    'any PCI, shall, by express grant, implication, estoppel or otherwise, be construed as expressing '
    'or implying any other rights in either Party, including, but not limited to, any rights of '
    'ownership of PCI, Intellectual Property, Technology, Inventions or Patents heretofore or '
    'hereafter owned, acquired, developed, or licensable by either Party and shall remain the '
    'exclusive property of the Disclosing Party or its licensors. Any such rights or licenses shall '
    'be the subject of one (1) or more separate agreements, but nothing herein requires either Party '
    'to enter into such an agreement.'
)

# ── NEW: Independent Pursuit clause ──────────────────────────────────────────
body('', bold_prefix='Independent Pursuit of Opportunities: ')
p = doc.paragraphs[-1]
p.runs[-1].text = (
    'Nothing in this Agreement shall limit or restrict either Party\u2019s right to independently '
    'pursue, develop, solicit, bid on, or perform government contracts, commercial opportunities, '
    'or any other business activities, whether or not similar to the Purpose described herein. '
    'Each Party acknowledges that the other may be pursuing or may independently pursue opportunities '
    'with the same or similar agencies, customers, or markets. Notwithstanding the foregoing, '
    'neither Party shall use or disclose the other Party\u2019s PCI in connection with any such '
    'independent pursuit, and all obligations of confidentiality set forth in this Agreement '
    'remain fully applicable to any independently pursued opportunities.'
)

# ══════════════════════════════════════════════════════════════════════════════
#  WARRANTIES
# ══════════════════════════════════════════════════════════════════════════════
heading('WARRANTIES')

body('', bold_prefix='Compliance: ')
p = doc.paragraphs[-1]
p.runs[-1].text = 'Both Parties represent and warrant that all applicable laws of the United States shall be obeyed and observed in the execution of this Agreement.'

body('', bold_prefix='Protection and Dissemination: ')
p = doc.paragraphs[-1]
p.runs[-1].text = (
    'The Receiving Party shall use the Disclosing Party\u2019s PCI in strict trust and confidence, '
    'with no less than the same care and discretion used with respect to similar information of its '
    'own, but not less than reasonable care, from the Effective Date of this Agreement. The Receiving '
    'Party shall be entitled to disclose the PCI without prior written consent to the following '
    'persons, entities and organizations who or which have a clear need to know in order to assess the PCI:'
)
bullet('employees, officers and directors of the Receiving Party; or')
bullet('professional consultants or agents retained by the Receiving Party for the purpose of evaluating Proprietary and/or Confidential Information.')

body('', bold_prefix='Compelled Disclosure: ')
p = doc.paragraphs[-1]
p.runs[-1].text = (
    'In the event any legal governmental or judicial order requires the disclosure of PCI, the '
    'Receiving Party of such PCI shall promptly, but in any event prior to such disclosure, (to the '
    'extent legally permitted) notify the Disclosing Party of the PCI of the requirement and provide '
    'reasonable aid and assistance if the Disclosing Party decides to oppose such governmental or '
    'judicial order, seek a protective order or other appropriate remedy or waive compliance with '
    'this Agreement. If such protective order or other remedy is not obtained, the Receiving Party shall:'
)
bullet('at the request and cost of the Disclosing Party, use its best reasonable efforts to obtain confidential treatment for such PCI; and')
bullet('only furnish that portion of the Disclosing Party\u2019s PCI that is legally required to be disclosed.')
body('The Receiving Party shall not be liable for any disclosure of PCI made pursuant to such governmental or judicial order if it has complied with the provisions of this paragraph.')

body('', bold_prefix='Return or Destruction of Materials: ')
p = doc.paragraphs[-1]
p.runs[-1].text = (
    'Upon expiration or termination of this Agreement, or at any time during the Term of this '
    'Agreement as requested by the Disclosing Party, any and all PCI provided to the Receiving Party '
    'shall be promptly returned or destroyed at the Disclosing Party\u2019s option, whereupon a '
    'certification of any such destruction executed by a duly authorized signor of the Receiving '
    'Party shall be delivered to the Disclosing Party (email sufficient). Notwithstanding the '
    'foregoing, each Party may retain a single archival or legal compliance copy of any PCI received '
    'under this Agreement solely to satisfy applicable legal, regulatory, or internal compliance '
    'record-keeping requirements. Any such retained copy shall remain subject to the confidentiality '
    'obligations of this Agreement in perpetuity and shall not be used for any other purpose.'
)

body('', bold_prefix='General Restrictions on Use: ')
p = doc.paragraphs[-1]
p.runs[-1].text = (
    'The Parties agree not to, nor allow others to, extract information from, translate, reverse '
    'engineer, disassemble, list, print, decode, decompile, alter, duplicate, reproduce, make copies '
    'of, create derivative works from, distribute or provide others with portions of the other '
    'Party\u2019s PCI, Intellectual Property, Technology, Inventions or Patents and Products, except '
    'to the extent allowed under any applicable law, or, as mutually agreed, in writing and '
    'incorporated into this Agreement. If applicable law permits such activities, any information '
    'so discovered must be promptly disclosed to the other Party and shall be deemed to be the PCI '
    'of the other Party. Notwithstanding the aforementioned, each Party retains ownership and rights '
    'to all PCI, Intellectual Property, Technology, Inventions or Patents and Products delivered to '
    'the other Party.'
)

# ══════════════════════════════════════════════════════════════════════════════
#  TERM AND TERMINATION
# ══════════════════════════════════════════════════════════════════════════════
heading('TERM AND TERMINATION')

body('', bold_prefix='Term and Termination: ')
p = doc.paragraphs[-1]
p.runs[-1].text = (
    'This Agreement shall be effective on the Effective Date stated herein and shall remain in '
    'effect for a period of three (3) years (\u201cTerm\u201d) unless the Parties mutually agree '
    'to extend this Agreement, in writing, via a bilateral modification. This Agreement may be '
    'terminated by either Party by giving thirty (30) days prior written notice to the other Party.'
)

body(
    'Upon termination, the Receiving Party shall promptly return or destroy, per the Disclosing '
    'Party\u2019s request, all PCI provided by the Disclosing Party, and shall not retain any '
    'copies thereof except as permitted by the archival copy provision set forth in the \u201cReturn '
    'or Destruction of Materials\u201d section above. If destroyed, a certification of any such '
    'destruction executed by a duly authorized officer of the Receiving Party shall be delivered '
    'to the Disclosing Party.'
)

body('', bold_prefix='Survival: ')
p = doc.paragraphs[-1]
p.runs[-1].text = (
    'The termination or expiration of this Agreement shall not supersede or affect the obligations '
    'of the Parties with respect to the provisions relating to inventions/patents, independent '
    'pursuit of opportunities, archival copy retention, choice of law, or disputes and arbitration, '
    'which shall survive such termination or expiration and remain in full force and effect. The '
    'obligation to protect the PCI shall survive for five (5) years from the Effective Date of this '
    'Agreement or from termination/expiration of this Agreement, whichever is longer; provided, '
    'however, that nothing herein is intended to limit or abridge the protection of trade secrets '
    'under applicable trade secrets law, and the protection of trade secrets of the Disclosing Party '
    'shall be maintained by the Receiving Party as such until they fall into the public domain.'
)

# ══════════════════════════════════════════════════════════════════════════════
#  AGREEMENT ADMINISTRATION
# ══════════════════════════════════════════════════════════════════════════════
heading('AGREEMENT ADMINISTRATION')

body('', bold_prefix='Points of Contact: ')
p = doc.paragraphs[-1]
p.runs[-1].text = (
    'Each Party shall designate in writing one or more individuals within their respective '
    'organizations as their representative(s) for directing performance of the Parties\u2019 '
    'obligations under this Agreement. These representative(s) shall be responsible to effectuate '
    'the requirements and responsibilities of the Parties under this Agreement, but shall not have '
    'authority to modify the Agreement. Designated authorized Parties may be changed at any time '
    'upon written notice.'
)

# ── POC Table ─────────────────────────────────────────────────────────────────
spacer()
table = doc.add_table(rows=5, cols=2)
table.style = 'Table Grid'

def cell_text(cell, label, value, bold_label=True):
    cell.text = ''
    p = cell.paragraphs[0]
    if bold_label:
        r1 = p.add_run(label)
        r1.bold = True
        r1.font.name = 'Times New Roman'
        r1.font.size = Pt(11)
    r2 = p.add_run(value)
    r2.font.name = 'Times New Roman'
    r2.font.size = Pt(11)

headers = table.rows[0].cells
headers[0].text = ''
headers[1].text = ''
p0 = headers[0].paragraphs[0]
r0 = p0.add_run('GUARDIAN POSSE, LLC')
r0.bold = True; r0.font.name = 'Times New Roman'; r0.font.size = Pt(11)
p1 = headers[1].paragraphs[0]
r1 = p1.add_run('BROWN FEDERAL SERVICES')
r1.bold = True; r1.font.name = 'Times New Roman'; r1.font.size = Pt(11)

data = [
    ('Name:', 'Travis Taylor & James (Kojie) Collins', 'Name:', '[Name]'),
    ('Title:', 'President & CEO', 'Title:', '[Title]'),
    ('Email:', 'travis@guardianposse.com\nkojie@guardianposse.com', 'Email:', '[Email]'),
    ('Phone:', '(479) 264-3080', 'Phone:', '[Phone]'),
]
for i, (l1, v1, l2, v2) in enumerate(data):
    row = table.rows[i + 1].cells
    cell_text(row[0], l1 + '  ', v1)
    cell_text(row[1], l2 + '  ', v2)

spacer()

body('', bold_prefix='Notices: ')
p = doc.paragraphs[-1]
p.runs[-1].text = (
    'For purposes of establishing and maintaining effective, direct communication between the Parties, '
    'any notice, demand, request, statement, or other writing required or permitted by this Agreement '
    '(collectively \u201cNotices\u201d) shall be in writing and be deemed to have been sufficiently '
    'given when delivered by certified or registered mail. Notices sent by any other means '
    '(i.e., electronic mail, facsimile, overnight delivery, courier and the like) are acceptable, '
    'subject to written confirmation of both the transmission and receipt of the Notice. Changes in '
    'any of the above appointments must be made in writing.'
)

# ══════════════════════════════════════════════════════════════════════════════
#  LAWS AND REGULATIONS
# ══════════════════════════════════════════════════════════════════════════════
heading('LAWS AND REGULATIONS')

body('', bold_prefix='Choice of Law: ')
p = doc.paragraphs[-1]
p.runs[-1].text = (
    'This Agreement and all of its amendments entered into after the Effective Date of this '
    'Agreement, no matter their place of negotiation, execution or performance, shall be interpreted '
    'and enforced pursuant to the laws of the State of Arkansas without regard to its conflict of '
    'law principles, and the Parties consent to the exclusive jurisdiction of the state and federal '
    'courts located in the State of Arkansas for any actions arising out of this Agreement.'
)

body(
    'If and to the extent that the Agreement involves U.S. Federal Procurement law, that body '
    'shall control to the fullest possible extent.'
)

body(
    'If any covenant, condition, term or provision contained in this Agreement is held or finally '
    'determined to be invalid, illegal or unenforceable in any respect, in whole or in part, such '
    'covenant, condition, term or provision shall be severed from this Agreement and the remaining '
    'covenants, conditions, terms or provisions herein shall continue in force and effect, and shall '
    'in no way be affected, prejudiced or disturbed thereby. This clause shall survive any expiration '
    'or termination of this Agreement.'
)

body('', bold_prefix='Disputes/Arbitration: ')
p = doc.paragraphs[-1]
p.runs[-1].text = (
    'The Parties agree to try in good faith to settle any disputes between themselves. Any dispute '
    'which cannot first be settled amicably and satisfactorily between the Parties shall be settled '
    'by arbitration in the State of Arkansas in accordance with the rules of the American '
    'Arbitration Association. The decision of the arbitrator(s) shall be final and binding on the '
    'Parties, and any award of the arbitrator(s) may be entered or enforced in any court of '
    'competent jurisdiction. The Arbitrator(s)\u2019 award may include compensatory damages against '
    'either Party. Under no circumstances will the Arbitrator(s) be authorized to, nor shall they, '
    'award punitive damages or multiple damages against either Party. The Arbitrators shall have the '
    'authority but not the obligation to award the costs of arbitration and reasonable attorney\u2019s '
    'fees to the prevailing Party; however, if the Arbitrators do not award such costs and fees, '
    'each Party will be responsible for its own costs incurred in arbitration except that the costs '
    'and fees imposed by the Arbitrators for their expenses shall be borne equally by the Parties. '
    'This clause shall survive any expiration or termination of this Agreement.'
)

body('', bold_prefix='Remedies: ')
p = doc.paragraphs[-1]
p.runs[-1].text = (
    'The Receiving Party acknowledges and agrees that, due to the unique nature of the Disclosing '
    'Party\u2019s PCI, there may be no adequate remedy at law for any breach of its obligations '
    'hereunder; that any such breach may result in irreparable harm to the Disclosing Party; and '
    'that, upon any such breach or threat thereof, the Disclosing Party shall have the right to:'
)
bullet('terminate this Agreement and/or demand the immediate return of all PCI;')
bullet('seek appropriate equitable relief to cover its actual damages incurred by reason of such breach, including, without limitation, its attorneys\u2019 fees and costs;')
bullet('seek appropriate injunctive relief; and')
bullet('pursue any other remedy available at law or in equity.')
body(
    'The Receiving Party shall notify the Disclosing Party in writing immediately upon the occurrence '
    'of any unauthorized release of PCI, whether inadvertent or otherwise, and shall use reasonable '
    'efforts to prevent or limit any further dissemination of such information. This clause shall '
    'survive any expiration or termination of this Agreement.'
)

body('', bold_prefix='Compliance: ')
p = doc.paragraphs[-1]
p.runs[-1].text = (
    'Each Party agrees to comply with all federal, state and local laws, statutes, ordinances and '
    'regulations which may be in effect during the Term of this Agreement. To the extent the '
    'obligations of the Parties hereunder involve access to information classified by the U.S. '
    'Government as \u201cConfidential\u201d or higher, the provisions of all applicable federal laws, '
    'statutes and regulations shall apply to this Agreement. The provisions of all applicable '
    'security and export control laws, statutes and regulations shall also apply hereto, and each '
    'Party agrees to comply with the foregoing.'
)

body('', bold_prefix='Export Control: ')
p = doc.paragraphs[-1]
p.runs[-1].text = (
    'Both Parties agree to comply with all applicable U.S. export laws concerning U.S.-origin PCI '
    'as contained in the Code of Federal Regulations, International Traffic in Arms Regulation '
    '(ITAR), the Export Administration Regulation (EAR), and the regulations of all other Federal '
    'Agencies which govern the export of U.S.-origin defense services (as defined in 22 CFR Part '
    '120.32 of the ITAR) and technical data (as defined in 22 CFR Part 120.33 of the ITAR) out of '
    'the United States.'
)

# ══════════════════════════════════════════════════════════════════════════════
#  GENERAL PROVISIONS
# ══════════════════════════════════════════════════════════════════════════════
heading('GENERAL PROVISIONS')

body('', bold_prefix='Entire Agreement: ')
p = doc.paragraphs[-1]
p.runs[-1].text = (
    'This Agreement, and all attachments incorporated by reference hereto, states the entire '
    'agreement between the Parties with respect to the subject matter herein, and all prior and '
    'contemporaneous understandings, representations and agreements, whether oral or in writing, '
    'are merged herein and superseded hereby.'
)

body('', bold_prefix='Headings: ')
p = doc.paragraphs[-1]
p.runs[-1].text = 'Headings are included for reference purposes only and are not to be considered in construing or interpreting this Agreement.'

body('', bold_prefix='Counterparts: ')
p = doc.paragraphs[-1]
p.runs[-1].text = 'This Agreement may be executed in counterparts, each of which shall be deemed an original, but all of which together shall constitute one and the same instrument.'

body('', bold_prefix='Severability: ')
p = doc.paragraphs[-1]
p.runs[-1].text = (
    'In the event that any provision of this Agreement is held by a court or other tribunal of '
    'competent jurisdiction to be unenforceable or illegal, such provision shall be severed and the '
    'remainder of the Agreement shall continue in full force and effect. In such event, the Parties '
    'agree to negotiate in good faith a substitute enforceable and legal provision that most nearly '
    'affects the intent of the Parties in entering into this Agreement.'
)

body('', bold_prefix='Amendments and Modifications: ')
p = doc.paragraphs[-1]
p.runs[-1].text = 'No alterations, modifications, releases or waivers of this Agreement, or any of the provisions herein, shall be effective unless agreed to in writing and executed by both Parties.'

body('', bold_prefix='Non-Assignment: ')
p = doc.paragraphs[-1]
p.runs[-1].text = (
    'This Agreement shall not, in whole or in part, be assigned, novated or otherwise transferred '
    'by operation of law or otherwise by either Party without the prior written consent of the other '
    'Party, which consent shall not be unreasonably withheld, and any attempted assignment will be '
    'void, except to the benefit of the Parties hereto and their respective successors. Any Change '
    'of Control (under this Agreement means any merger, consolidation, sale of all or substantially '
    'all of the assets or sale of a substantial block of stock) of a Party shall be deemed an '
    'assignment that requires the prior written consent of the other Party. Any such assignment, '
    'novation or transfer not in accordance with this provision shall be a material breach of this '
    'Agreement and shall be grounds for immediate termination thereof by the non-breaching Party, '
    'in addition to any other remedies that may be available at law or in equity to the '
    'non-breaching Party. Each Party shall bear the costs and expenses it may incur in complying '
    'with this Agreement.'
)

body('', bold_prefix='Non-Waiver of Rights: ')
p = doc.paragraphs[-1]
p.runs[-1].text = (
    'Any waiver of any provision of this Agreement, intentional or otherwise, shall not be deemed '
    'a waiver of any other provisions of this Agreement. The failure of either Party to insist upon '
    'performance of any provision of this Agreement, or to exercise any right, remedy or option '
    'provided herein, shall not be construed or deemed as a waiver of the right to assert any of '
    'the same at any time thereafter.'
)

body('', bold_prefix='Relationship of the Parties: ')
p = doc.paragraphs[-1]
p.runs[-1].text = (
    'This Agreement shall not be deemed a commitment to any business relationship or future dealings '
    'between the Parties and the rights and obligations of the Parties shall be only those expressly '
    'set forth herein. Nothing contained herein shall authorize, empower or deem a Party to: '
    '(i) assume or create any obligation or responsibility whatsoever, whether express or implied, '
    'on behalf of or in the name of any other Party; (ii) represent or hold itself out as an '
    'employee, partner, agent or franchisee of the other Party in any manner; or (iii) bind any '
    'other Party in any manner or make any representation, warranty, covenant, agreement or '
    'commitment on behalf of the other Party.'
)

body('', bold_prefix='Future Obligations: ')
p = doc.paragraphs[-1]
p.runs[-1].text = (
    'The disclosure of PCI by the Disclosing Party to the Receiving Party shall not result in any '
    'obligation on the part of either Party to enter into any future agreement relating to such PCI '
    'or to undertake any other obligation not set forth in a written agreement signed by the '
    'Parties hereto.'
)

body('', bold_prefix='Disclaimer \u2014 No Warranty: ')
p = doc.paragraphs[-1]
p.runs[-1].text = (
    'Neither Party warrants that the PCI it discloses hereunder will meet the requirements of the '
    'other Party or that such PCI, when combined with other information or when used in a particular '
    'manner by the Receiving Party, will be sufficient or suitable to the Receiving Party\u2019s '
    'purposes. All PCI is provided \u201cAS IS\u201d and neither Party makes any warranty regarding '
    'the accuracy, appropriateness or reliability of such information.'
)

# ══════════════════════════════════════════════════════════════════════════════
#  SIGNATURE BLOCK
# ══════════════════════════════════════════════════════════════════════════════
doc.add_page_break()

sig_intro = doc.add_paragraph()
sig_intro.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
r = sig_intro.add_run(
    'IN WITNESS WHEREOF, the Parties have executed this Agreement by their duly authorized '
    'Representatives as of the date first set forth above.'
)
r.font.name = 'Times New Roman'
r.font.size = Pt(12)
sig_intro.paragraph_format.space_after = Pt(20)

sig_table = doc.add_table(rows=7, cols=2)
sig_table.style = 'Table Grid'

sig_data = [
    ('GUARDIAN POSSE, LLC', 'BROWN FEDERAL SERVICES'),
    ('Signature: ___________________________', 'Signature: ___________________________'),
    ('Date: ________________________________', 'Date: ________________________________'),
    ('Name: Travis Taylor & James (Kojie) Collins', 'Name: ___________________________'),
    ('Title: President & CEO', 'Title: ___________________________'),
    ('Phone: (479) 264-3080', 'Phone: ___________________________'),
    ('Email: kojie@guardianposse.com', 'Email: ___________________________'),
]

for i, (left, right) in enumerate(sig_data):
    row = sig_table.rows[i].cells
    for cell, text in [(row[0], left), (row[1], right)]:
        cell.text = ''
        p = cell.paragraphs[0]
        r = p.add_run(text)
        r.font.name = 'Times New Roman'
        r.font.size = Pt(11)
        r.bold = (i == 0)
        p.paragraph_format.space_after = Pt(4)

# ══════════════════════════════════════════════════════════════════════════════
#  SAVE
# ══════════════════════════════════════════════════════════════════════════════
out = '/home/runner/workspace/NDA_GuardianPosse_BrownFederalServices.docx'
doc.save(out)
print(f"Saved: {out}")
