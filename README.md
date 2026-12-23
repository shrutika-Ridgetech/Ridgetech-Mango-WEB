# Ridgetech website with the Mango Agentforce chatbot

A static copy of the public Ridgetech website (www.ridgetech.io) with the Mango Agentforce chatbot
added. It is served by GitHub Pages at https://shrutika-ridgetech.github.io/Ridgetech-Mango-WEB/.

## What comes from where

- **Website** (`index.html`, `privacy.html`, `terms.html`, `sms-terms.html`, `assets/`, `fonts/`,
  `marketing-assets/`, `icon.png`): the built output of `apps/web` in the private
  `RidgetechAdmin/ridgetech-portal` repository (`public/marketing-pages`, `public/marketing-assets`,
  `public/assets`, `public/fonts`, `app/icon.png`). Paths were made relative so the site works under the
  GitHub Pages subpath.
- **Mango chatbot**: the Salesforce Embedded Messaging deployment `Ridgetech_Mango`, at the end of
  `index.html`, with its chat-window styles in the `<style>` block in the `<head>`.

## Updating the website

Edit the website in `ridgetech-portal` (`apps/web/marketing`), build it there, then copy the new
output here, make the paths relative again, and keep the Mango block in `index.html`.
