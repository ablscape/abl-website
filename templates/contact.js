'use strict';

const { esc } = require('../lib/html');
const { pageHead } = require('./parts');
const { telHref } = require('./layout');

// Contact: where the firm is, and one form for new inquiries. What the firm does is on the Capabilities page; how a
// project proceeds is on the Process page, which the parenthesis under the form's heading links to (it stood under
// the address as a sentence until November 23, 2026, when the firm asked for it under "Tell us about your project").
// The form asks for a name, an email, a phone (optional), an organization (optional), the kind of project, where it
// is and what is needed: the firm asked on November 23, 2026 for the budget and the start date to come off and for
// a phone field ("remove the Approximate Budget and 'When do you hope to start' fields; add an optional phone field").
// The two cadets stood on the heading's rule until the same day ("remove the cadets figure").
module.exports = function contact(ctx) {
  const { site, u } = ctx;
  const c = site.contact;
  const types = Array.isArray(c.projectTypes) ? c.projectTypes : [];
  // The raised planting bed from the Gateway Triangle concept sheet (February 2020), cut from the full scan so that the
  // flowers and the lettering "LEXINGTON, EST. 1778" are sharp, stands on the band at the right, over the firm's block:
  // the town's welcome above the firm's address (Thomas, November 22, 2026: "these should totally go somewhere too").
  // File static/assets/img/planter-1180.jpg, multiplied onto the page.
  const foot = `<figure class="page-foot planter" aria-hidden="true"><img src="${u('/assets/img/planter-1180.jpg')}" width="1180" height="171" alt="" loading="lazy"></figure>`;

  return {
    title: 'Contact',
    bodyClass: 'page-contact has-foot',
    description: `Contact ${site.name} at ${site.address.join(', ')}, or send a project inquiry.`,
    body: `${pageHead(ctx, site.contact && site.contact.backdrop, `<div class="page-head">
  <h1>Contact</h1>
</div>`)}
<div class="contact-grid">
  <div class="contact-details">
    <address>
      <p>${site.address.map(esc).join('<br>')}</p>
      <p><a href="${telHref(site.phone)}">${esc(site.phone)}</a></p>
      ${site.emails.map((e) => `<p>${esc(e.label)}<br><a href="mailto:${esc(e.address)}">${esc(e.address)}</a></p>`).join('\n      ')}
    </address>
  </div>
  <form class="inquiry" name="inquiry" method="POST" action="${u('/contact/sent/')}" data-netlify="true" netlify-honeypot="website">
    <h2>Tell us about your project</h2>
    <p class="form-pointer"><a class="text-link" href="${u('/process/')}">(How a project proceeds)</a></p>
    <p class="trap"><label>Leave this field empty <input name="website" tabindex="-1" autocomplete="off"></label></p>
    <p><label for="f-name">Name</label><input id="f-name" name="name" type="text" autocomplete="name" required></p>
    <p><label for="f-email">Email</label><input id="f-email" name="email" type="email" autocomplete="email" required></p>
    <p><label for="f-phone">Phone <span class="optional">optional</span></label><input id="f-phone" name="phone" type="tel" autocomplete="tel"></p>
    <p><label for="f-org">Organization <span class="optional">optional</span></label><input id="f-org" name="organization" type="text" autocomplete="organization"></p>
    <p><label for="f-type">Kind of project</label>
      <select id="f-type" name="project-type" required>
        <option value="">Choose one</option>
        ${types.map((t) => `<option>${esc(t)}</option>`).join('\n        ')}
      </select></p>
    <p><label for="f-place">Where is it?</label><input id="f-place" name="location" type="text" required></p>
    <p><label for="f-need">What do you need?</label><textarea id="f-need" name="scope" rows="4" required></textarea></p>
    <p><button type="submit">Send inquiry</button></p>
  </form>
</div>`,
    foot,
  };
};
