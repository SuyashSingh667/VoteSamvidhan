/** @type {import('tailwindcss').Config} */
module.exports = {
    content: ["./index.html", "./index_8.html"],
    darkMode: "class",
    theme: {
        extend: {
            colors: {
                "on-primary":"#ffffff","on-secondary":"#ffffff","on-primary-fixed":"#2e1500","on-primary-container":"#693800","tertiary-fixed":"#ffd9e4","primary-container":"#ff9933","error":"#ba1a1a","on-surface-variant":"#554336","secondary-container":"#8dfa9e","inverse-on-surface":"#ffefd3","secondary-fixed-dim":"#71dd85","on-tertiary-container":"#88004d","on-primary-fixed-variant":"#6d3a00","surface-tint":"#8f4e00","outline-variant":"#dbc2b0","secondary-fixed":"#8dfa9e","surface":"#fff8f2","on-background":"#251a02","on-secondary-container":"#007431","background":"#fff8f2","surface-variant":"#f6e0b7","tertiary-container":"#ff8eba","surface-container-high":"#fce6bc","on-secondary-fixed":"#002109","surface-container-lowest":"#ffffff","primary":"#8f4e00","on-tertiary-fixed":"#3e0020","surface-container-low":"#fff2de","surface-container":"#ffecc9","tertiary-fixed-dim":"#ffb0cc","on-surface":"#251a02","secondary":"#006e2e","outline":"#887364","inverse-primary":"#ffb77a","on-secondary-fixed-variant":"#005321","on-tertiary":"#ffffff","on-tertiary-fixed-variant":"#8d0050","on-error":"#ffffff","primary-fixed":"#ffdcc2","surface-container-highest":"#f6e0b7","on-error-container":"#93000a","error-container":"#ffdad6","tertiary":"#b8006b","primary-fixed-dim":"#ffb77a","inverse-surface":"#3b2f12","surface-dim":"#edd8af","surface-bright":"#fff8f2"
            },
            spacing: {"margin-desktop":"48px","unit":"4px","stack-overlap":"-12px","margin-mobile":"16px","gutter":"24px"},
            fontFamily: {"label-caps":["Space Mono","monospace"],"body-md":["Work Sans","sans-serif"],"body-lg":["Work Sans","sans-serif"],"headline-lg-mobile":["Anybody","sans-serif"],"headline-md":["Anybody","sans-serif"],"display-stencil":["Anybody","sans-serif"],"headline-lg":["Anybody","sans-serif"]},
            fontSize: {"label-caps":["12px",{"lineHeight":"1.2","fontWeight":"700"}],"body-md":["16px",{"lineHeight":"1.6","fontWeight":"400"}],"body-lg":["18px",{"lineHeight":"1.6","fontWeight":"500"}],"headline-lg-mobile":["32px",{"lineHeight":"1.1","fontWeight":"900"}],"headline-md":["32px",{"lineHeight":"1.2","fontWeight":"800"}],"display-stencil":["64px",{"lineHeight":"1.0","letterSpacing":"0.05em","fontWeight":"900"}],"headline-lg":["48px",{"lineHeight":"1.1","letterSpacing":"-0.02em","fontWeight":"900"}]}
        }
    },
    plugins: []
}
