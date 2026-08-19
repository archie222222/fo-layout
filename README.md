# Fibre optic dot layout

> **Working build.** This branch is `main` with the `RETIRED` switch set to
> false, so the tool is fully operational. `main` is the retired build served
> from GitHub Pages; putting this one into service is a matter of pointing Pages
> at this branch, which keeps the URL every issued link already carries.
> Contact: contact@archieapa.com

Interactive setting out tool for a starry sky fibre optic installation on six
feature wall panels. Generates the dot pattern with a vertical density gradient,
previews the lit effect across four lighting conditions, and issues the
fabrication drawing, coordinate schedule and client preview.

Open `index.html`. That is the whole application.

## Deploying

Any static host. For GitHub Pages: push, then Settings, Pages, deploy from
branch, root. The `.nojekyll` file is already here.

Serving this branch publicly makes the exports and the traced client geometry
available to anyone with the URL. If that is not the intention, put it behind a
host that authenticates before it serves the file rather than behind an
unguessable address: the page is a single static file and cannot gate itself.

Keep this branch in step with `main` by rebasing it, never by editing the two
copies apart. The only difference is one token, and it has to stay that way:
every link already issued omits the panel geometry whenever it matches the
built in defaults, so a build whose defaults had drifted would draw a different
wall from an old link and give no sign of it.

## Tests

```
npm install
npm test
```
