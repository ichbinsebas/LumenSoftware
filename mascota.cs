// Lumi para Windows. Sin acceso a cuentas, portapapeles ni archivos del usuario.
using System;
using System.Diagnostics;
using System.Threading;
using System.Windows;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Media.Imaging;
using System.Windows.Controls;
using System.Windows.Threading;
using System.IO;

class Mascota : Window {
    readonly string baseUrl;
    readonly Image icon;
    readonly TranslateTransform offset = new TranslateTransform();
    readonly Rect bounds = SystemParameters.WorkArea;
    readonly DispatcherTimer watch = new DispatcherTimer();
    Point anchor;
    bool dragging;
    int server;
    public Mascota(int port, int pid, string img) {
        baseUrl = "http://127.0.0.1:"+port+"/";
        server = pid;
        Title="Lumi · Lumen";
        Width=98; Height=110;
        WindowStyle=WindowStyle.None;
        AllowsTransparency=true;
        ResizeMode=ResizeMode.NoResize;
        ShowActivated=false; ShowInTaskbar=false; Topmost=true;
        Background=Brushes.Transparent;
        Left=bounds.Right-Width-20; Top=bounds.Bottom-Height-20;
        var src = new BitmapImage();
        src.BeginInit();
        src.CacheOption=BitmapCacheOption.OnLoad;
        src.UriSource=new Uri(Path.GetFullPath(img));
        src.EndInit(); src.Freeze();
        icon=new Image {Source=src,Width=86,Height=86,RenderTransform=offset,Cursor=Cursors.Hand,
            ToolTip="Lumi · Clic para conversar, arrastra para mover. Menú con el botón derecho."};
        RenderOptions.SetBitmapScalingMode(icon, BitmapScalingMode.HighQuality);
        Content=icon;
        icon.MouseLeftButtonDown+=(o,e)=>{anchor=e.GetPosition(this);dragging=true;icon.CaptureMouse();};
        icon.MouseMove+=(o,e)=>{
            if(!dragging||e.LeftButton!=MouseButtonState.Pressed||(e.GetPosition(this)-anchor).Length<4)return;
            dragging=false;icon.ReleaseMouseCapture();
            if(Mouse.LeftButton==MouseButtonState.Pressed)try{DragMove();}catch(InvalidOperationException){}
            Left=Math.Min(Math.Max(Left,bounds.Left),bounds.Right-Width);
            Top=Math.Min(Math.Max(Top,bounds.Top),bounds.Bottom-Height);
        };
        icon.MouseLeftButtonUp+=(o,e)=>{bool open=dragging;dragging=false;icon.ReleaseMouseCapture();if(open)Open("#lumi");};
        icon.LostMouseCapture+=(o,e)=>{dragging=false;};
        KeyDown+=(o,e)=>{if(e.Key==Key.Escape)Close();else if(e.Key==Key.Enter)Open("#lumi");};
        var menu=new ContextMenu();
        menu.Items.Add(Action("Conversar con Lumi",()=>Open("#lumi")));
        menu.Items.Add(Action("Abrir calendario",()=>Open("#calendario")));
        menu.Items.Add(Action("Inicio de Lumen",()=>Open("")));
        menu.Items.Add(new Separator());
        var move=new MenuItem{Header="Flotar",IsCheckable=true,IsChecked=SystemParameters.ClientAreaAnimation};
        move.Click+=(o,e)=>Animate(move.IsChecked);menu.Items.Add(move);
        menu.Items.Add(Action("Cerrar mascota",()=>Close()));
        icon.ContextMenu=menu;Animate(move.IsChecked);
        watch.Interval=TimeSpan.FromSeconds(2);
        watch.Tick+=(o,e)=>{if(!Alive())Close();};
        watch.Start();Closed+=(o,e)=>watch.Stop();
    }
    bool Alive(){try{using(var p=Process.GetProcessById(server))return !p.HasExited;}catch{return false;}}
    void Open(string hash){
        if(!Alive()){Close();return;}
        try{Process.Start(new ProcessStartInfo(baseUrl+hash){UseShellExecute=true});}
        catch{MessageBox.Show("Abre "+baseUrl+hash+" en tu navegador.","Lumi");}
    }
    MenuItem Action(string label,System.Action click){
        var option=new MenuItem{Header=label};option.Click+=(o,e)=>click();return option;
    }
    void Animate(bool on){
        var motion=new DoubleAnimation(-5,5,TimeSpan.FromSeconds(2.2)){
            AutoReverse=true,RepeatBehavior=RepeatBehavior.Forever,EasingFunction=new SineEase{EasingMode=EasingMode.EaseInOut}};
        offset.BeginAnimation(TranslateTransform.YProperty,on?motion:null);
    }
    [STAThread] public static int Main(string[] args){
        int port, pid;
        if(args.Length<3||!int.TryParse(args[0],out port)||port<1||port>65535||!int.TryParse(args[1],out pid)||pid<1)return 2;
        bool owned;
        using(var guard=new Mutex(true,"Local\\LumenPrismaMascota"+port,out owned)){
            if(!owned)return 0;
            try{
                var pet=new Mascota(port,pid,args[2]);
                if(args.Length==4&&args[3]=="--test"){
                    pet.Measure(new Size(pet.Width,pet.Height));
                    pet.Arrange(new Rect(0,0,pet.Width,pet.Height));
                    bool ok=pet.Alive()&&pet.icon.Source.Width>0&&pet.icon.ContextMenu.Items.Count==6;
                    pet.Close();return ok?0:3;
                }
                return new Application().Run(pet);
            }catch{return 4;}finally{guard.ReleaseMutex();}
        }
    }
}

