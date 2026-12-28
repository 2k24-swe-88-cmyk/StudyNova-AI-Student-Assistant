/* StudyNova light-only Ocean theme */
(()=> {
 try{localStorage.removeItem("studynova-theme-v1")}catch{}
 document.documentElement.dataset.theme="light";
 document.documentElement.dataset.themeChoice="light";
 document.documentElement.style.colorScheme="light";
 window.StudyNovaTheme={get:()=>"light",resolved:()=>"light",set:()=>{},toggle:()=>{}};
})();
